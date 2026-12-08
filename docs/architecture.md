# Architecture

Handoff is a Next.js application that turns Fiber **hold invoices** into a consumer escrow flow.
This document describes the components, the data flow, and the boundary between what the app owns
and what the Fiber protocol owns.

## Components

```mermaid
flowchart TB
    subgraph Browser
        UI["Next.js UI · design/<br/>/ · /rent · /sell · /h/[id] · /matrix"]
    end

    subgraph Server["Next.js server"]
        ROUTES["app/api/*<br/>thin HTTP layer"]
        DOMAIN["lib/domain<br/>orders · handoffs · state-machine · status"]
        FIBER["lib/fiber<br/>rpc · chain · amounts · types"]
        DB["lib/db<br/>store · repo · types"]
        ERR["lib/http<br/>errors · validation · handler"]
        DATA[("data/db.json")]
    end

    subgraph Fiber["Fiber Network Node v0.10.1"]
        ESC["Escrow node :8227"]
        PAY["Payer node :8237"]
    end

    CHAIN["CKB testnet"]

    UI --> ROUTES
    ROUTES --> DOMAIN
    ROUTES --> ERR
    DOMAIN --> FIBER
    DOMAIN --> DB
    DB --> DATA
    FIBER --> ESC
    FIBER --> PAY
    ESC <-->|"public channel 300 CKB"| PAY
    ESC --> CHAIN
    PAY --> CHAIN
```

| Component | Responsibility | Location |
|---|---|---|
| UI | Renders listings, checkout, proof drawer, state matrix. Talks only to `/api/*` | `handoff/design`, `handoff/app` |
| Route handlers | Parse/validate requests, translate domain errors to HTTP codes | `handoff/app/api` |
| Domain | Order lifecycle, HELD/expiry/release/cancel rules, fee math, status projection | `handoff/lib/domain` |
| Fiber adapter | Typed JSON-RPC client, chain→currency mapping, amount helpers | `handoff/lib/fiber` |
| Repository | Read/write the JSON document atomically (temp file + rename) | `handoff/lib/db` |
| Uploads | Validate, store and serve listing photos | `handoff/lib/domain/uploads.ts`, `handoff/app/api/uploads` |
| HTTP layer | Zod schemas, `AppError` mapping, one JSON envelope | `handoff/lib/http` |

## Data flow

1. **Upload photos** — `POST /api/uploads` accepts multipart images (JPEG/PNG/WebP, 5 MB each,
   max 6), sniffs the magic bytes, stores them under `DATA_DIR/uploads/<uuid>.<ext>` and returns
   `/api/uploads/<name>` references. `GET /api/uploads/<name>` serves them with a strict filename
   pattern, so traversal is rejected.
2. **Create listing** — `POST /api/handoffs` validates with Zod (2-6 photo references required),
   stores a handoff, returns the id.
3. **Create order** — `POST /api/handoffs/:id/orders`:
   - refuses the request with `409 CONFLICT` when the listing's stored asset differs from the
     deployment's configured asset (`assertAssetMatchesConfig`), *before* any RPC call. Fiber
     settles one asset per payment, so an invoice can never be issued for a listing the
     deployment has no channels for;
   - reads the configured asset (CKB or RUSD), parses the price to integer base units;
   - generates a 32-byte **preimage** and `sha256(preimage)` as the payment hash;
   - calls Fiber `new_invoice` with `payment_hash` (this is what makes it a *hold* invoice),
     `expiry = 900 s`, `final_expiry_delta = 86_400_000 ms`;
   - stores the order with the preimage **server-side only**.
4. **Pay** — `POST /api/orders/:id/pay` makes the payer node call `send_payment` with an explicit
   `max_fee_amount` (1% of the amount) and `timeout`.
5. **Observe** — `POST /api/orders/:id/sync` reads `get_invoice` on the merchant node and
   `get_payment` on the payer node (the merchant has no sender session). `invoice = Received`
   moves the order to `HELD`.
6. **Release** — `POST /api/orders/:id/release` calls `settle_invoice` with the stored preimage,
   polls until the invoice reports `Paid`, then persists `RELEASED`. The balance change happens in
   the channel; no CKB transaction is created for the payment.
7. **Meter** (rental mode) — `POST /api/sessions` picks a ready channel and records the cap;
   `POST /api/sessions/:id/tick` sends one **keysend** payment of the per-unit price to the
   merchant node and appends it; `POST /api/sessions/:id/stop` closes the session;
   `GET /api/sessions?handoffId=…` lists sessions so a reloaded client can find and close a meter
   it lost track of. One running meter per listing is enforced inside the store's write lock, and a
   meter idle for 30 minutes is treated as abandoned so it cannot lock a listing forever.
8. **Cancel** — `POST /api/orders/:id/cancel` calls `cancel_invoice`; the held TLC is rejected and
   the payer's payment becomes `Failed`.
9. **Expiry** — when the payment window passes, the server cancels the invoice and re-reads it.
   If the invoice is still payable the order is **not** marked `EXPIRED`; if it raced into
   `Received` the order becomes `HELD`.

## State machine

```text
AWAITING_PAYMENT ── invoice Received ──► HELD ── settle ──► RELEASED
       │                                  └──── cancel ───► CANCELLED
       └── invoice Expired/Cancelled ────────────────────► EXPIRED
```

Invariants enforced in code and tests:

- one active order per handoff (a new order requires the listing to be `OPEN`);
- `HELD` requires the invoice to be `Received`/`Paid`, never only the sender's status;
- release is idempotent and only valid from `HELD`;
- the preimage never appears in an API response, a log, or the client bundle;
- money is always integer base units; formatting happens at the UI edge.

## Blockchain interaction

Fiber owns the on-chain logic. The app calls JSON-RPC methods and reads their status; it never
builds or signs a CKB transaction. Channel funding, commitment and close/dispute scripts are part
of the Fiber protocol (`fiber-scripts`), not this repository. Payments and settlements are
off-chain; CKB is used to open a channel, close it, or enforce a dispute.
[smart-contracts.md](smart-contracts.md) for the exact network, hashes and what is deliberately
absent.

### Currency and units

- The invoice currency is derived from `node_info.chain_hash`
  (`lib/fiber/chain.ts`): mainnet → `Fibb`, testnet → `Fibt`, unknown → `Fibd`.
- `amount` is a u128 hex string in base units (8 decimals for CKB and RUSD), `expiry` is seconds,
  `final_expiry_delta` is milliseconds (FNN 0.10.1 accepts 9,600,000 ms – 14 days).
- Verified against `fiber-json-types` v0.10.1; details in [fiber-reference.md](fiber-reference.md).

## Dependencies and boundaries

- **No custom contracts, no external database, no third-party services at runtime except the wallet
  connector.** The buyer's wallet (CCC: JoyID, OKX, UniSat…) is used for **identity only**; it never
  signs or funds a payment in this build.
- The only runtime dependency is an FNN RPC endpoint (two when the demo payer is enabled). Setting
  `FIBER_RPC_URL=demo` removes even that: the rail in `lib/fiber/demo-rail.ts` runs in process.
- The demo rail mirrors FNN semantics — including the receiver-side `Payment session not found` —
  so the app's fallback logic is exercised without a node. `scripts/mock-fiber.ts` wraps the same
  module over two JSON-RPC ports for local development and `npm run verify`.

## Known constraints

- The JSON store and the uploaded photos are single-process files under `DATA_DIR`; both are lost
  on redeploy unless the directory is a persistent volume.
- The demo payer is a node-side wallet, not a user wallet; a public deployment should set
  `DEMO_PAYER=false`.
- Routing currently relies on a direct channel; public relays need a publicly reachable node.
