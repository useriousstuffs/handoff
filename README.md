# Handoff

**Escrow and metered rental for in-person trades. Inspect first. Pay safe.**

Handoff lets two strangers exchange a physical item — or rent one by the unit — without
prepaying and without trusting each other. The buyer's funds sit in a Fiber **hold invoice**
and are released by the buyer after an in-person inspection, or returned by cancelling it.
When someone would rather rent than buy, the same listing can be **metered**: the buyer
authorises a number of units and the app pays per unit with invoice-free Fiber keysend
payments, so nothing is locked up front and the seller is paid only for what ran.

- **Status:** testnet prototype. Both flows are verified end-to-end on **CKB testnet**
  through the product's own HTTP API: escrow settle/refund, and a meter whose three keysend
  ticks moved exactly the amount paid (2.46 CKB in the latest run). The RUSD stablecoin rail
  is implemented but deferred while the Stable++ faucet is broken (see
  [the RUSD note](docs/evidence/2026-12-04-rusd-blocked.md)).
- **Demo video:** [3-minute narrated walkthrough](https://drive.google.com/file/d/1B7UVmxnYJnpzMRc9l0bV6gDgKVqWfvh1/view?usp=sharing)
  · [scene list and how it was recorded](docs/demo/README.md)
- **Network:** CKB testnet (Pudge) · Fiber Network Node v0.10.1
- **Stack:** Next.js 16 · TypeScript · Tailwind 4 · JSON document store · no backend services
- **Docs:** [project description](#project-description) · [API reference](docs/api.md) ·
  [architecture](docs/architecture.md) · [evidence](docs/evidence)

---

## At a Glance

The full story — both modes, the Fiber primitives behind them, and what is deliberately not
built — is in [Project description](#project-description). This is the fast status view.

**What is implemented**

| Area | Status |
|---|---|
| Hold invoice created by the product | Implemented — real, on CKB testnet |
| Buyer payment locks funds (`Received` / `Inflight`) | Implemented |
| Release settles the hold in the channel (`Paid` / `Success`) | Implemented |
| Cancel refunds the buyer (`Cancelled` / `Failed`) | Implemented |
| **Meter mode** — pay per unit with invoice-free `keysend` ticks, capped, one meter per listing | Implemented — real testnet |
| **Token rail (UDT)** — `DEMO_ASSET=UDT` + `UDT_TYPE_SCRIPT`; verified with testnet cWBTC | Implemented — real testnet hold, settle and refund |
| **Seller payout** — seller invoice validated for the exact net, paid at release | Implemented — real testnet |
| **`/rent` entry point** — meter-first page with live pricing maths, rentable listings, and stated limits | Implemented |
| Listing photos (2–6 uploads, byte-sniffed, traversal-safe) | Implemented |
| Order state machine, listing UI, proof drawer, state matrix | Implemented |
| Responsive layout and accessibility | Verified (8 widths, contrast, focus, targets) |
| RUSD stablecoin rail | Implemented in code as the UDT rail; Stable++'s own token is unusable (faucet returns contract error 26), so the rail is demonstrated with testnet **cWBTC** |
| In-app payer | A platform-hosted testnet node, labelled as such in the UI |
| Public relay routing | Not implemented — needs a node with a public announced address |
| Wallet identity (CCC + JoyID) | Implemented — connect/disconnect, address recorded on the order and shown on the receipt |
| Browser-funded payments | Not implemented — payments still come from the platform testnet payer |
| Hosted deployment | Live at https://handoff-3.vercel.app (demo rail + KV store) |

**Run it locally (about two minutes, no funds needed)** — see
[Getting Started](#getting-started): mock Fiber rail, seeded listings, `http://localhost:3000`.
No database, Docker or wallet required.

**Testnet evidence**

- Settle: payment `0x7e37f674174731b0f68cfb8bee8d799d6dadcfde460eb039cacf67f52f4e3fbb` —
  invoice `Paid`, payment `Success`
- Refund: payment `0x38c90b846233af0c608d7fd5476a01b7ef17c4e15e2de2f58ebdf2fefca5b391` —
  invoice `Cancelled`, payment `Failed`
- Channel funding transaction on testnet (committed):
  [`0xa50139df…2926e`](https://pudge.explorer.nervos.org/transaction/0xa50139df68bba78bad29fcc1a4a8e63637cadae913c971278765cdc44612926e)
- Meter on testnet: 3 keysend ticks × 0.5 CKB over one ready channel —
  payer −1.5 CKB, merchant +1.5 CKB exactly, `METER=PASS`
  ([evidence](docs/evidence/2026-12-05-meter-mode.md))
- Full record: [docs/evidence/2026-12-04-final-e2e.md](docs/evidence/2026-12-04-final-e2e.md)

**Where the code is**

| Path | Contents |
|---|---|
| [`handoff/lib/domain/orders.ts`](handoff/lib/domain/orders.ts) | Escrow engine: invoice creation, HELD logic, release, cancel, expiry |
| [`handoff/lib/fiber/rpc.ts`](handoff/lib/fiber/rpc.ts) | Typed Fiber JSON-RPC client (v0.10.1) |
| [`handoff/lib/fiber/chain.ts`](handoff/lib/fiber/chain.ts) | Chain hash to invoice currency mapping |
| [`handoff/app/api/`](handoff/app/api) | HTTP surface used by the UI |
| [`handoff/design/`](handoff/design) | Product UI: discovery, seller desk, checkout, proof drawer, state matrix |

---

## Project description

### What Handoff is

Handoff is a payment product for **in-person physical trades**, built on Fiber Network. It
gives a private seller one reusable link that does two jobs — and the seller chooses which
jobs the link does when creating it:

1. **Sell it now — escrow.** The buyer locks the asking price in a Fiber hold invoice; the
   seller can prove the money exists before travelling; the buyer inspects the item and
   releases, or cancels and gets the money back.
2. **Rent it by the unit — meter.** The buyer authorises a number of units. The app pays the
   seller one invoice-free Fiber payment per unit at the rental price, stops at the
   authorised cap, and nothing is deposited or refunded.

A listing is created as *Sell only*, *Rent only* or *Sell or rent*. A sell-only link refuses
the meter, a rent-only link refuses escrow, and a both link accepts either.

Both modes share the same listing, the same in-person meetup, and the same Fiber channel
between the buyer's node and the merchant's node. What changes is the payment primitive:
a **hold invoice** for a sale, repeated **keysend** payments for a rental.

### The problem

Two strangers meeting to trade a used GPU, camera, phone or hardware wallet have exactly two
bad options:

- **Prepay** and hope the item is real, or **hand it over** and hope the payment is real.
  Blind trust loses money on both sides, and many trades simply never happen.
- **Use a middleman.** Escrow.com takes ~3% and days; human middlemen take 2–5%; marketplace
  platforms add fees, accounts and shipping assumptions that do not fit a cash-style meetup.

The same gap exists for rentals. A camera for a weekend, a desk for an afternoon, a GPU for
a render: the owner wants to be paid for usage, the renter refuses to prepay in full, and
neither side wants a deposit-plus-refund negotiation. Card rails solve this with holds and
chargebacks; a peer-to-peer payment network needs the equivalent primitive.

### Why Fiber, concretely

Fiber is not used as a badge here; each mode maps to a specific mechanism:

| Handoff behaviour | Fiber mechanism | Why it matters |
|---|---|---|
| Buyer locks the price, seller sees "funds secured" | `new_invoice` with `payment_hash` and no preimage → a **hold invoice** | The payment is committed but not captured. The seller can verify funds exist; the buyer keeps the cancel option until release. |
| Buyer releases after inspection | `settle_invoice` with the stored preimage | Settlement happens inside the channel in seconds, with no on-chain transaction per trade. |
| Buyer walks away / item is not as described | `cancel_invoice` | The held TLC is rejected and the payer's payment becomes `Failed`; the listing re-opens. |
| Rental pays per unit with no deposit | `send_payment` with `keysend: true` + `target_pubkey` + `amount` | Invoice-free micro-payments: no preimage exchange per tick, no lock-up, no refund step. |
| One deployment, one settlement asset | `DEMO_ASSET` sets CKB or RUSD; the invoice carries the UDT type script only when RUSD is configured | A Fiber payment is single-asset end to end, so the app refuses a listing priced in an asset the deployment has no channels for. |
| Chain-agnostic correctness | Currency (`Fibb`/`Fibt`/`Fibd`) is derived from `node_info.chain_hash`, not hardcoded | Pointing the app at mainnet or devnet does not silently mint testnet invoices. |
| Meter cannot drain the platform wallet | Channel `local_balance` read before a tick and used as a spend guard (25% cap) | The payer is a hosted node; the guard bounds what one session can move. |

Real value moved on testnet during development: a 100 CKB channel between two local FNN
nodes, escrow settlements and refunds, and meter ticks that changed the channel balances by
exactly the amount paid.

### Who it is for

Crypto-native communities that already meet in person — local hardware-trading groups,
photography clubs, maker spaces — where members hold CKB or a stablecoin and currently
settle with cash or blind trust. The first audience is deliberately one community, not a
broad marketplace: the product needs density of in-person meetups more than reach.

The rental mode extends the same audience to people who own gear but will not sell it.

### What is implemented today

| Capability | State |
|---|---|
| Listing with 2–6 validated photos and a shareable link | Working |
| Listing mode: sell only, rent only, or both — with separate sale and per-unit prices | Working |
| Hold-invoice escrow: create, pay, observe `Received`, release, cancel, expire | Working on real testnet |
| Meter: start, per-unit keysend ticks, server-side cap, stop, resume after reload | Working on real testnet |
| `/rent` page: meter-first entry point with live pricing and rentable listings | Working |
| One running meter per listing; idle meters closed after 30 minutes | Working |
| Asset guard: a listing priced in another asset is refused before an invoice exists | Working |
| Proof drawer: invoice, payment hash, statuses, channel effect | Working |
| Seller payout to an external address | Working on real testnet: the seller saves a Fiber invoice, the server validates it for the exact net amount, and release pays it after settling the hold |
| Browser wallet / non-custodial payer | **Not built**; the payer is a platform-hosted testnet node |
| Public relay routing | **Not built**; payments need both nodes reachable |
| Hosted deployment | **None**; run it locally |

The escrow rail settles in **CKB** because the Stable++ RUSD faucet cannot fund a channel
(its contract rejects even a 1 RUSD self-transfer). The RUSD code path exists and is
config-switchable; the demo does not pretend to use it.

### What Handoff is not

It is not a marketplace (no feed beyond demo data, no chat, no shipping), not a dispute
service (cancel is the buyer's exit; there is no arbitrator), and not a custodian in the
"we hold your money" sense — funds sit in a Fiber channel controlled by the two nodes, with
the caveat that today's payer is operated by the platform.

---

## Features

| Feature | What the user does | What happens | Status |
|---|---|---|---|
| Seller listing | Fills item, price, meetup window, place, inspection notes, and picks 2-6 photos | `POST /api/handoffs` validates with Zod and stores the listing plus photo references; a shareable link is generated | Implemented |
| Listing photos | Chooses 2-6 images (JPEG, PNG or WebP, 5 MB each) | Files go to `POST /api/uploads` and are stored in `DATA_DIR/uploads`; creation is rejected with fewer than 2 | Implemented |
| Buyer checkout | Opens the link and taps Lock | Server creates a Fiber hold invoice (`payment_hash`, 24 h hold window, 15 min payment window); order becomes `AWAITING_PAYMENT` | Implemented |
| Pay the hold | Taps "Pay with demo wallet" | The platform payer node calls `send_payment`; the merchant node observes `invoice = Received`; order becomes `HELD` | Implemented |
| Funds-secured proof | Opens the receipt and the Fiber panel | Shows invoice and payment status, the payment hash and the encoded invoice; the preimage stays on the server | Implemented |
| In-person hand-off | Shows the table pass and inspects the item | No chain action; the seller sees "funds secured, not captured" | Implemented |
| Release | Confirms "Release … to seller" | `settle_invoice` reveals the preimage; invoice `Paid`, payment `Success`; channel balances update, and CKB is only touched when the channel closes or a dispute is enforced | Implemented |
| Cancel / refund | Taps "Cancel and refund" | `cancel_invoice` rejects the held payment; invoice `Cancelled`, payment `Failed`; the listing re-opens | Implemented |
| Expiry | Does nothing | An unpaid invoice expires; the order becomes `EXPIRED` and the listing re-opens. If the invoice races into `Received`, the order becomes `HELD` instead | Implemented |
| State matrix | Visits `/matrix` | Documents every order, invoice and payment state with its recovery path | Implemented |
| RUSD pricing | Runs with `DEMO_ASSET=RUSD` | UDT type script is passed through invoices and payments | Limited — real RUSD is blocked by the Stable++ faucet |
| One asset per deployment | Runs with any `DEMO_ASSET` | The ticker and every amount label follow the configured asset; `createOrder` rejects a listing stamped with another asset (`409 CONFLICT`) before any invoice is minted | Implemented (ADR-016) |
| **Meter mode** | A renter opens `/rent`, picks a listing, chooses units and presses **Start meter** | Repeated **keysend** payments (invoice-free) of `rentPrice` per unit from the renter's node to the owner's node, capped at the authorised units; **Stop meter** ends it. Metered units pay the full rental price — the 1% fee applies to escrow releases only | Implemented — proven on real testnet (`METER=PASS`) |
| **Listing mode** | Seller picks *Sell only*, *Rent only* or *Sell or rent* on the create form, with a separate sale price and per-unit rental price | `createHandoffSchema` stores `mode` plus only the prices that apply; order/meter/payout each refuse the wrong mode with `409` | Implemented (`MODES=PASS`, `UI_MODES=PASS`) |
| **Edit terms** | Seller copy → **Edit price or mode** on an open listing | `PATCH /api/handoffs/:id` updates mode and prices; refused while a buyer holds it or a meter runs. A sale-price change clears the saved payout invoice | Implemented (`EDIT=PASS`, `EDIT_UI=PASS`) |
| Public relay routing | — | Multi-hop payments through public relays | Not implemented — needs a publicly reachable node |
| Browser wallet | — | JoyID/CCC connection instead of the demo payer | Not implemented |
| Seller payout | Seller pastes a Fiber invoice for the exact net amount (seller copy of the handoff page) | `POST /api/handoffs/:id/payout` parses it with `parse_invoice`, checks currency, CKB-vs-UDT and the exact net, stores it on the listing; release settles the hold and pays that invoice from the escrow node | Implemented |
| Notifications | — | Email or Telegram updates | Not implemented |

---

## Screenshots

Screenshots are captured from the local build at 1440 px and 390 px. There is no hosted instance,
so these are the only published views.

| Screen | Desktop | Mobile |
|---|---|---|
| Landing | [landing-desktop](docs/screenshots/landing-desktop.png) | [landing-mobile](docs/screenshots/landing-mobile.png) |
| Rent it (`/rent`) | [rent-desktop](docs/screenshots/rent-desktop.png) | [rent-mobile](docs/screenshots/rent-mobile.png) |
| Seller desk | [seller-desk-desktop](docs/screenshots/seller-desk-desktop.png) | [seller-desk-mobile](docs/screenshots/seller-desk-mobile.png) |
| Listing mode selector | [seller-mode](docs/screenshots/seller-mode.png) | — |
| Checkout | [funds-secured-desktop](docs/screenshots/funds-secured-desktop.png) | [checkout-mobile](docs/screenshots/checkout-mobile.png) |
| Funds secured | — | [funds-secured-mobile](docs/screenshots/funds-secured-mobile.png) |
| Seller payout (seller copy) | [payout-panel](docs/screenshots/payout-panel.png) | — |
| Meter running | [meter-running](docs/screenshots/meter-running.png) | — |
| Meter stopped | [meter-stopped](docs/screenshots/meter-stopped.png) | — |
| Released | — | [released-mobile](docs/screenshots/released-mobile.png) |
| Refunded | — | [refunded-mobile](docs/screenshots/refunded-mobile.png) |
| State matrix | [state-matrix-desktop](docs/screenshots/state-matrix-desktop.png) | — |

All screenshots show `DEMO_ASSET=CKB`, so amounts read in CKB. Sold/cancelled states were
captured in mock mode; the meter shots come from the real FNN testnet rail.

![Landing page](docs/screenshots/landing-desktop.png)

---


## How It Works

```mermaid
sequenceDiagram
    autonumber
    actor S as Seller
    actor B as Buyer
    participant App as Handoff (Next.js)
    participant FNN as Fiber node (escrow)
    participant Pay as Fiber node (payer)
    participant CKB as CKB testnet

    S->>App: Upload 2-6 photos (POST /api/uploads)
    App-->>S: Photo URLs
    S->>App: Create listing (item, price, meetup window, photos)
    App-->>B: Shareable /h/:id link
    B->>App: Open link, tap Lock
    App->>FNN: new_invoice (payment_hash, 24h hold, 15m expiry)
    FNN-->>App: invoice_address, invoice Open
    B->>App: Pay with demo wallet
    App->>Pay: send_payment(invoice, max fee, timeout)
    Pay->>FNN: payment locked in the channel
    App->>FNN: get_invoice returns Received
    App-->>B: HELD, "Funds secured in escrow"
    Note over B,S: In-person meetup and inspection
    alt Happy path
        B->>App: Release
        App->>FNN: settle_invoice(payment_hash, preimage)
        Note over FNN,CKB: Balances update off-chain. CKB on close or dispute
        FNN-->>App: Paid (payment Success)
        App-->>S: SOLD, released receipt
    else Deal falls through
        B->>App: Cancel and refund
        App->>FNN: cancel_invoice
        FNN-->>App: Cancelled (payment Failed)
        App-->>B: Refunded, listing re-opens
    end
```

**What runs where**

- **Frontend** — the design in `handoff/design`, rendered by Next.js App Router pages. It never
  talks to Fiber directly.
- **Backend** — Next.js route handlers (`handoff/app/api`), Zod validation and domain services in
  `handoff/lib/domain`.
- **Fiber adapter** — `handoff/lib/fiber` is the only module that speaks JSON-RPC to FNN. It derives
  the invoice currency from `node_info.chain_hash` instead of hardcoding a network.
- **Storage** — one JSON document (`handoff/data/db.json`, gitignored) behind a repository
  interface. No external database.
- **Uploads** — seller photos are written to `DATA_DIR/uploads` and served by
  `GET /api/uploads/<name>`; only the references are stored on the handoff.
- **Chain** — two FNN v0.10.1 nodes (merchant and payer) joined by a funded channel. CKB funds the
  channel; balances update off-chain and settle on CKB only when the channel closes or a dispute
  is enforced. The current channel ids and balances are listed under
  [Blockchain Integration](#blockchain-integration).

**Where settlement happens**

`settle_invoice` and `cancel_invoice` update the channel state between the two nodes. No CKB
transaction is created per payment; CKB is used to open the channel, to settle balances when the
channel closes, and to enforce disputes. Source:
[How Fiber Network Works](https://www.fiber.world/docs/how-it-works).

**State machine enforced by the server**

```text
AWAITING_PAYMENT -- invoice Received --> HELD -- settle --> RELEASED
       |                                 |
       | invoice Expired/Cancelled       +-- cancel -----> CANCELLED
       +-----------------------------------------------> EXPIRED
```

`HELD` follows the merchant's invoice state, not the sender's payment status: on FNN the merchant
node has no sender session for an incoming hold. Expiry is only applied when the node confirms the
invoice can no longer be paid; if it raced into `Received`, the order becomes `HELD` instead. See
[docs/evidence/2026-12-04-code-review.md](docs/evidence/2026-12-04-code-review.md).

The hold-invoice preimage is the release secret. It is stored with the order, used by
`settle_invoice`, and removed from every HTTP response by `handoff/lib/domain/order-view.ts`; a unit
test pins that behaviour.

### Meter flow (rent by the unit)

The same listing can be rented instead of sold. There is no invoice and no deposit: the buyer
authorises a number of units and each unit is one invoice-free Fiber payment.

```mermaid
sequenceDiagram
    autonumber
    actor B as Buyer (renter)
    participant App as Handoff (Next.js)
    participant Pay as Fiber node (payer)
    participant FNN as Fiber node (merchant)

    B->>App: Start meter (units = 4)
    App->>Pay: list_channels (pick a ready channel, check the 25% spend guard)
    App-->>B: Session RUNNING, 0/4 units
    loop each unit, at most one tick in flight
        B->>App: POST /api/sessions/:id/tick
        App->>Pay: send_payment(keysend, target_pubkey, amount)
        Pay->>FNN: keysend TLC, no invoice
        App->>Pay: get_payment until Success / Failed
        App-->>B: unitsUsed, spent, remainingCap
    end
    B->>App: Stop meter
    App-->>B: COMPLETED receipt (units used, amount moved)
```

What the server enforces, and why:

- **Cap on money, not clicks.** `unitsUsed` counts `Success` and `Inflight` ticks; a `Failed` tick
  is kept for audit but does not consume a unit. Reaching the cap completes the session.
- **One tick at a time.** A second concurrent tick returns `409`; this is what stops a double click
  or a second tab from paying twice for the same unit.
- **Async settlement is reconciled.** A tick can return as `Inflight`; reads and `stop` re-check
  `get_payment` and move it to `Success` (counting the amount) or `Failed`.
- **Unknown dispatch is handled by balance.** FNN rejects keysend that carries a `payment_hash`, so
  the node chooses it; if `send_payment` throws, the server compares the channel's outbound balance
  before and after and records a pending tick when money actually left.
- **Spend guard.** A session may authorise at most 25% of the channel's outbound balance, so one
  session cannot drain the platform payer node.
- **Lifecycle.** One running meter per listing, a closed listing cannot be metered, and a meter idle
  for 30 minutes is treated as abandoned so a crashed client cannot block the listing.

Ticks are irreversible — there is no invoice to cancel — which is why the cap and the concurrency
guard live on the server. Full contract: [docs/api.md](docs/api.md#meter-sessions).

---

## Technology Stack

| Layer | Technology | Used for |
|---|---|---|
| Frontend | Next.js 16.5 (App Router), React 19.3, TypeScript 5 | Routes, server rendering, strict typing |
| Styling | Tailwind CSS 4.3 plus the imported design system | UI tokens, layouts, responsive behaviour |
| Icons | lucide-react | Icon set used by the design |
| Fonts | Google Fonts (Plus Jakarta Sans, Barlow Condensed, JetBrains Mono) | Typography; system fonts are the fallback |
| Validation | Zod 3.24 | Request bodies and environment parsing |
| Backend | Next.js route handlers on the Node runtime | REST API consumed by the UI |
| Domain | Plain TypeScript services and an explicit state machine | Escrow rules and invariants |
| Storage | JSON document behind a repository interface | Listings, orders, events |
| Blockchain | CKB testnet (Pudge) | Channel funding, close and dispute enforcement |
| Payments | Fiber Network Node v0.10.1 over JSON-RPC | Hold invoices, transfers, settlement |
| Tooling | ESLint 10, Vitest 3, tsx, Next build | Lint, unit tests, scripts, production build |

---


## Architecture

```mermaid
flowchart LR
    subgraph Browser
        UI["Next.js UI<br/>design/<br/>/ · /rent · /sell · /h/[id] · /matrix"]
    end

    subgraph App["Handoff server (Next.js)"]
        API["Route handlers<br/>app/api/*"]
        DOM["Domain services<br/>lib/domain"]
        FIB["Fiber adapter<br/>lib/fiber"]
        REPO["Repository<br/>lib/db"]
        STORE[("JSON store<br/>data/db.json")]
    end

    subgraph Nodes["Fiber Network Node v0.10.1"]
        ESC["Merchant node<br/>RPC 8227"]
        PAY["Payer node<br/>RPC 8237"]
    end

    CKB["CKB testnet"]

    UI --> API
    API --> DOM
    DOM --> FIB
    DOM --> REPO --> STORE
    API --> UPLOADS[("Uploads<br/>data/uploads")]
    FIB --> ESC
    FIB --> PAY
    ESC <-->|"public channel, 300 CKB"| PAY
    ESC --> CKB
    PAY --> CKB
```

The browser only speaks HTTP to the Next.js server. The server owns the preimage, talks to both
Fiber nodes and keeps order state locally. Settlement is never inferred from the UI: invoice and
payment statuses come from FNN and are re-read before a terminal state is persisted.

Fiber errors are mapped to explicit API codes (`INSUFFICIENT_LIQUIDITY`, `INVOICE_EXPIRED`,
`PAYMENT_FAILED`, `CONFLICT`, `NOT_FOUND`, `FIBER_UNAVAILABLE`) in
`handoff/lib/http/errors.ts`, so the UI can offer a recovery action instead of a dead end.

Further detail: [docs/architecture.md](docs/architecture.md) · RPC schemas and units:
[docs/04-FIBER.md](docs/04-FIBER.md) · decision log: [docs/06-DECISIONS.md](docs/06-DECISIONS.md).

---

## Getting Started

**Prerequisites:** Node.js 20.9 or newer (developed on Node 24), npm. No database, Docker or wallet
is required for the local demo.

### Local demo (mock rail)

```bash
git clone <this-repository>
cd handoff
npm install

# terminal 1 — local Fiber JSON-RPC simulator on ports 18227 / 18228
npm run mock:fiber

# terminal 2
npm run seed          # four demo listings
npm run dev           # http://localhost:3000
```

Open **http://localhost:3000**, then use Seller desk → create a listing → Preview as buyer → Lock →
Pay with demo wallet → Funds secured → Release (or Cancel and refund).

Checks:

```bash
npm run check     # typecheck, lint, 79 unit tests
npm run verify    # mock end-to-end: release, cancel, expiry (starts its own mock on 18227)
npm run build     # production build
npm run start     # serve the build on :3000
```

### Real testnet mode

Node setup, faucet claims and channel opening are documented in
[docs/08-RUNBOOK.md](docs/08-RUNBOOK.md). With two funded nodes running (escrow RPC 8227, payer RPC
8237):

```powershell
cd handoff
npm run seed            # listings priced in CKB
npm run serve:real      # app on :3000 against the real nodes
npm run e2e:real        # create, pay, HELD, release   (spends 0.5 CKB)
npm run e2e:real:cancel # create, pay, HELD, refund    (spends and returns 0.5 CKB)
```

Both scripts assert against the node (`Paid`/`Success`, `Cancelled`/`Failed`) and print a JSON
summary.

**Routes:** `/` discovery, `/rent` rental entry point, `/sell` seller desk, `/h/:id` checkout, `/matrix` state matrix,
`/api/health` rail health, `/api/fiber/status` node version, asset and channels.

Detailed setup and troubleshooting: [docs/getting-started.md](docs/getting-started.md).

---

## Configuration

Copy [`handoff/.env.example`](handoff/.env.example) to `handoff/.env.local`. Every variable is
optional; the defaults target the local mock rail.

| Variable | Required | Default | Purpose |
|---|---|---|---|
| `FIBER_RPC_URL` | no | `http://127.0.0.1:8227` | Merchant/escrow FNN JSON-RPC endpoint, or `demo` for the in-process rail |
| `FIBER_RPC_TOKEN` | no | — | Bearer token when the node enables auth |
| `PAYER_RPC_URL` | no | `http://127.0.0.1:8237` | Payer FNN endpoint used by the in-app payer, or `demo` |
| `PAYER_RPC_TOKEN` | no | — | Bearer token for the payer node |
| `DEMO_MODE` | no | `true` | `true` uses the demo rail, `false` uses real FNN |
| `DEMO_PAYER` | no | `true` | Enables the in-app payer button; set `false` for a public deployment where buyers pay from their own wallet |
| `DEMO_ASSET` | no | `CKB` | Rail: `CKB` or `UDT` (`RUSD` is a legacy alias for `UDT`) |
| `UDT_TYPE_SCRIPT` | for `UDT` | — | Exact UDT type script JSON, e.g. testnet cWBTC |
| `UDT_SYMBOL` | no | `UDT` | Ticker shown in the UI for the UDT rail, e.g. `cWBTC` |
| `DEMO_AUTOSEED` | no | `true` on Vercel, else `false` | Seed the four showcase listings when the store is empty |
| `RUSD_TYPE_SCRIPT` | only for `RUSD` | — | Exact UDT type script JSON; the mock placeholder is deliberately invalid |
| `FEE_BPS` | no | `100` | Seller fee in basis points (100 = 1%) |
| `PAYER_MAX_FEE_BPS` | no | `100` | Cap on the routing fee the payer accepts |
| `PAYMENT_TIMEOUT_SECONDS` | no | `90` | `send_payment` timeout |
| `DATA_DIR` | no | `./data` (`/tmp/handoff` on Vercel) | Where `db.json` and `uploads/` are written |
| `NEXT_PUBLIC_APP_URL` | no | `http://localhost:3000` | Base URL used when building share links |

Never commit `.env.local`, node keys (`data/ckb/key`, `fiber/store`) or wallet seeds; `.gitignore`
excludes them.

---


## Blockchain Integration

No smart contracts were written or deployed by this project. Handoff integrates with Fiber at the
RPC level; the on-chain logic belongs to the Fiber protocol.

| Item | Value |
|---|---|
| Chain | CKB testnet (Pudge) |
| Chain hash | `0x10639e0895502b5688a6be8cf69460d76541bfa4821629d86d62ba0aae3f9606` |
| Node software | Fiber Network Node v0.10.1 (`fnn`, `fnn-cli`) |
| Contracts authored here | None |
| Protocol scripts | Funding lock, commitment lock and simple UDT, shipped with Fiber ([fiber-scripts](https://github.com/nervosnetwork/fiber-scripts)); executed by the node, not by this code |
| RUSD dependency | Stable++'s `stablepp-usdpp-typescript` (`code_hash 0x1142755a…f21a`, `args 0x878fcc6f…439b`); currently blocked by its faucet |
| Bank/wallet SDK | None; the demo payer is a node-side testnet wallet |

Public testnet artefacts (read from the running nodes, 2026-12-05):

| Item | Value |
|---|---|
| Merchant node address | `ckt1qzda0cr08m85hc8jlnfp3zer7xulejywt49kt2rr0vthywaa50xwsqdlsp4ghcdgdsc4camcqy5cr83dhgehj6gc03ka8` |
| Merchant node pubkey | `02bb8f260c127f1d58117cfe2fa13de73e8faa4b78d9bd97c0673d9492d5b2c069` |
| Payer node address | `ckt1qzda0cr08m85hc8jlnfp3zer7xulejywt49kt2rr0vthywaa50xwsq0wukwukm8kezrqhtdjr4aru46fvkzz6nquyh2ke` |
| Payer node pubkey | `0391829f9cb468d9a2c63b7a5cfe0df0e0c0618539c1ca86ae1c71f738c87c7389` |
| **Active channel** | `0x4f32ebb8c244bba348a2029baccfd1bd70c66a54740a51522133acc88a004d84` — private, 100 CKB, `ChannelReady`; payer 97 / merchant 3 at the time of writing |
| Channel funding transaction | [`0xa50139df…2926e`](https://pudge.explorer.nervos.org/transaction/0xa50139df68bba78bad29fcc1a4a8e63637cadae913c971278765cdc44612926e), committed on testnet (public channel `0x847f01ad…`) |
| Legacy channel `0x847f01ad…` | public, 200 CKB, `ChannelReady` — counterparty is the **retired** payer key (password lost on 2026-12-05), so it can no longer carry payments |
| Legacy channel `0xa109cae2…` | private, 400 CKB, same retired counterparty |

The payer node was re-provisioned on 2026-12-05 after its key password was lost; the two legacy
channels above are still `ChannelReady` but unusable. The active rail is the 100 CKB channel
`0x4f32ebb8…`. See [`docs/08-RUNBOOK.md`](docs/08-RUNBOOK.md) §G for the key-provisioning rule.

RPC methods used by the app: `node_info`, `new_invoice`, `get_invoice`, `settle_invoice`,
`cancel_invoice`, `list_channels`, `get_payment`, and `send_payment` in two modes — with an
`invoice` (escrow) and with `keysend: true` + `target_pubkey` (meter ticks). Channel opening
(`connect_peer`, `open_channel`, `accept_channel`, `abandon_channel`) is only used by scripts and
manual runs.

Verified flows:

| Flow | Payment hash | Result |
|---|---|---|
| Settle | `0x7e37f674174731b0f68cfb8bee8d799d6dadcfde460eb039cacf67f52f4e3fbb` | invoice `Paid`, payment `Success`, order `RELEASED` |
| Refund | `0x38c90b846233af0c608d7fd5476a01b7ef17c4e15e2de2f58ebdf2fefca5b391` | invoice `Cancelled`, payment `Failed`, order `CANCELLED`, listing re-opened |
| Meter tick 1 | `0x4ac3e47dbd…` (session `ses_832f7a32…`) | keysend `Success`, 0.5 CKB moved |
| Meter tick 3 | `0xb86f6d818a…` (same session) | keysend `Success`; session stopped at 3 units, 1.5 CKB total |
| Settle (earlier) | `0x810d363bb4eb41c9dcbddd8f8a20d58014b259c7baae37b15796e67e240fa7d4` | `Paid` / `Success` |
| Settle (earlier) | `0xfaabc55f2eda0304bcb3dcda541b8fdee0c285bd63a6b1e0ac96b614e07cc212` | `Paid` / `Success` |

These are Fiber payment hashes, not CKB transaction hashes. Settlement is visible as a channel
balance change; the amounts are recorded in the evidence documents.

Network, contracts, addresses and wallet requirements are documented in detail in
[docs/smart-contracts.md](docs/smart-contracts.md).

---

## Testing

| Suite | Command | Scope |
|---|---|---|
| Typecheck, lint, unit tests | `npm run check` | TypeScript, ESLint, 77 Vitest tests |
| Unit tests only | `npm test` | Amount parsing/formatting, order state machine, chain-to-currency mapping, Fiber error mapping, channel-state flags, asset guard, DB store corruption, preimage redaction, stale-meter arithmetic |
| Coverage | `npm run test:coverage` | Vitest coverage report |
| Mock end-to-end | `npm run verify` | create, pay, HELD, release; cancel; expiry, against the mock node |
| Real end-to-end (settle) | `npm run e2e:real` | Through the product API on CKB testnet; asserts `Paid`/`Success` |
| Real end-to-end (refund) | `npm run e2e:real:cancel` | Asserts `Cancelled`/`Failed` and that the listing re-opens |
| Photo upload smoke | `npm run smoke:photos` | Uploads two images, serves one, blocks traversal, rejects a one-photo listing, then creates a two-photo listing |
| RUSD smoke | `npm run smoke:rusd` | Preflights the payer's RUSD balance and exits clearly while the faucet is broken |
| Meter mode | `npm run e2e:meter` | Starts a session on a live listing, asserts a duplicate start returns 409, drips three keysend ticks, stops it, and checks the peer's balance moved by exactly the amount paid (needs the app in real mode + both FNN nodes) |
| Seller payout | `npm run e2e:payout` | Rejects a wrong-amount payout invoice, saves the correct one, locks + releases, then asserts the payout payment is `Success` and that the escrow node kept exactly the seller fee while the seller wallet lost exactly that fee |

UI verification was run with a Playwright harness kept outside the repository because it embeds
machine-specific paths. Results from the last run:

```text
interaction flows   58 steps, 0 failures, no console errors   (1440 / 768 / 390)
layout sweep        40 checks, 0 overflow, 0 console errors   (5 routes x 8 widths)
contrast            0 failing text styles (WCAG AA, measured)
keyboard focus      22 tab stops, 0 without a visible ring
tap targets         0 controls under 24 x 24 px
```

References: [final end-to-end](docs/evidence/2026-12-04-final-e2e.md),
[responsive audit](docs/evidence/2026-12-04-responsive-audit.md),
[design and contrast pass](docs/evidence/2026-12-04-studio-redesign.md).

Known limitations:

- The real end-to-end scripts need two funded FNN nodes with an open channel and are not CI-safe.
- There is no CI pipeline and no browser-test runner committed to the repository.
- Multi-hop routing, RUSD and wallet connection cannot be tested end-to-end yet.
- One settlement asset per deployment: a listing priced in another asset is refused at order time.
  Letting the buyer pay with whatever they hold needs seller-side liquidity in that asset, or a swap
  counterparty — see ADR-016 in [docs/06-DECISIONS.md](docs/06-DECISIONS.md).

---

## Deployment

A demo deployment runs at **https://handoff-3.vercel.app** on the in-process demo rail (no Fiber
node attached). There is no public deployment against a real Fiber node yet. Two shapes are
supported.

### Vercel — hosted demo (no node required)

The app lives in `handoff/`, so set **Root Directory = `handoff`** when importing the repository;
Vercel detects Next.js. No environment variables are required: on Vercel the rail defaults to
`demo`, `DATA_DIR` to `/tmp/handoff`, and the four showcase listings seed themselves on an empty
store with photos that ship in `public/`.

Override only if you want something different:

```dotenv
FIBER_RPC_URL=demo
PAYER_RPC_URL=demo
DEMO_MODE=true
DEMO_PAYER=true
DEMO_ASSET=CKB
NEXT_PUBLIC_APP_URL=https://<project>.vercel.app
```

`demo` runs the rail in process (`lib/fiber/demo-rail.ts`) — the same logic the HTTP simulator in
`scripts/mock-fiber.ts` wraps — so the hosted demo needs no Fiber node and no network.

Caveats, stated plainly: `/tmp` is ephemeral, so orders, edits and uploads reset on a cold start
(the listings re-seed themselves); and because the rail is per instance, a payment should be
completed in the same session that created the invoice. Nothing settles on CKB in this mode.
Attaching a KV store (Vercel → Storage → Upstash for Redis) makes the data persist across cold
starts with no code change. Details: [docs/deployment.md](docs/deployment.md).

### Server — real Fiber mode

| Piece | Requirement |
|---|---|
| App host | A long-running Node process (`npm run build`, `npm run start`); serverless is unsuitable because the JSON store and the FNN connection are stateful |
| Fiber node | FNN v0.10.1 reachable from the app, preferably with a public announced address |
| Payer | A second funded node behind `PAYER_RPC_URL`, or `DEMO_PAYER=false` so buyers pay from their own wallet |
| Storage | `DATA_DIR` on a persistent volume; it holds `db.json` and `uploads/`, both lost on redeploy |
| Secrets | `FIBER_RPC_TOKEN` and `PAYER_RPC_TOKEN` through the host's secret manager |
| TLS | Standard HTTPS for the app; required if Fiber RPC is proxied |

For real Fiber on Vercel, replace the two `demo` values with publicly reachable FNN endpoints and
set `DEMO_MODE=false`.

After deployment, check `GET /api/health` and `GET /api/fiber/status`, then run one small trade and
confirm the invoice moves from `Open` to `Received` to `Paid` on the node.

Full notes: [docs/deployment.md](docs/deployment.md). Node setup:
[docs/08-RUNBOOK.md](docs/08-RUNBOOK.md).

---


## Roadmap

None of the following is implemented:

1. Restore the RUSD rail once Stable++ fixes its faucet or supplies testnet RUSD.
2. Run the merchant node on a host with a public address so payments can arrive over public relays.
3. Browser-funded payments. Wallet **identity** already ships (CCC connect, address on the order);
   paying from that wallet is an infrastructure phase, not a UI toggle: it needs a browser Fiber
   node, a `/wss/` peer, funded channel liquidity and an announced merchant node.
   See [docs/IMPLEMENTATION-PLAN.md](docs/IMPLEMENTATION-PLAN.md) §6 (W0-W3).
4. Move the seller payout to a separate wallet per seller (today the escrow node pays the
   seller's invoice from its own balance, which is correct but couples payout liquidity to one
   node).
5. Multi-asset settlement: let a buyer pay with the asset they hold. This is swap infrastructure, not
   a currency dropdown. Fiber performs a swap only when a channel path has sufficient liquidity
   (docs: "multi-asset payments and swaps … when a channel path with sufficient liquidity exists"),
   and the documented atomic-swap pattern is two hold invoices sharing one payment hash. Handoff
   would need a counterparty that quotes and funds the other leg before the escrow window closes.
6. Replace the JSON store with a database, add idempotency keys and an append-only event log.
7. Add email or Telegram notifications for "funds secured" and "release due".
8. Add seller reputation and a path for the "not as described after release" case.
9. Add rate limits, RPC authentication in front of the app, tracing and CI.

---

## Contributing

The project follows a documentation-first workflow: changes start from a written acceptance
criterion in [docs/](docs), Fiber calls stay inside `handoff/lib/fiber`, and every change must pass
`npm run check` and `npm run build`. Decisions are recorded in
[docs/06-DECISIONS.md](docs/06-DECISIONS.md); open questions live in
[docs/07-OPEN-QUESTIONS.md](docs/07-OPEN-QUESTIONS.md).

## License

No open-source license has been chosen for this repository. Add a `LICENSE` file before any public
release.

---

## Repository Layout

```text
repository/
├── README.md                  project overview (this file)
├── docs/
│   ├── README.md              documentation index
│   ├── api.md                   HTTP API reference (routes, schemas, errors)
│   ├── architecture.md        components, data flow, Fiber interaction
│   ├── getting-started.md     setup and troubleshooting
│   ├── smart-contracts.md     network, contracts, addresses, wallets
│   ├── deployment.md          hosting requirements
│   ├── 01-PRODUCT.md … 10-VALIDATION.md   project log: product, plan, ADRs, runbook
│   ├── evidence/              verified claims, payment hashes, audits
│   └── screenshots/           UI screenshots used above
├── tools/
│   └── check-links.mjs        internal Markdown link checker
└── handoff/                   application (Next.js)
    ├── app/                   routes, API handlers, layout
    ├── components/            shell and providers
    ├── design/                product UI (pages, components, domain, seed data)
    ├── lib/                   env, Fiber adapter, domain, db, http, utils
    ├── scripts/               mock node, seed, end-to-end scripts, real-mode launcher
    ├── public/                product images and attribution
    ├── tests/                 Vitest suites
    └── README.md              application notes (design import, real mode)
```

## Documentation

| Document | Contents |
|---|---|
| [Demo video](https://drive.google.com/file/d/1B7UVmxnYJnpzMRc9l0bV6gDgKVqWfvh1/view?usp=sharing) | 3-minute narrated walkthrough (hosted; scenes in [docs/demo](docs/demo/README.md)) |
| [docs/IMPLEMENTATION-PLAN.md](docs/IMPLEMENTATION-PLAN.md) | Authoritative plan: cited protocol facts, phases, gates, validation matrix |
| [docs/README.md](docs/README.md) | Index of all documentation |
| [docs/api.md](docs/api.md) | HTTP API reference: every route, schema, error code, session rules |
| [docs/architecture.md](docs/architecture.md) | Components, data flow, Fiber interaction, constraints |
| [docs/getting-started.md](docs/getting-started.md) | Local setup, environment, mock and real mode, troubleshooting |
| [docs/smart-contracts.md](docs/smart-contracts.md) | Network, contracts, addresses, wallet requirements |
| [docs/deployment.md](docs/deployment.md) | Build, hosting, production configuration |
| [docs/04-FIBER.md](docs/04-FIBER.md) | Verified v0.10.1 RPC schemas, units, hold-invoice lifecycle |
| [docs/06-DECISIONS.md](docs/06-DECISIONS.md) | Decision log |
| [docs/07-OPEN-QUESTIONS.md](docs/07-OPEN-QUESTIONS.md) | Unknowns and their resolution |
| [docs/08-RUNBOOK.md](docs/08-RUNBOOK.md) | Node setup, mock mode, troubleshooting |
| [docs/09-DEMO-WALKTHROUGH.md](docs/09-DEMO-WALKTHROUGH.md) | Demo walkthrough script |
| [docs/evidence/](docs/evidence) | Evidence for every technical claim |

## Known Gaps

- The app runs locally; the hosted demo (`handoff-3.vercel.app`) uses the in-process demo rail, not
  a public Fiber node.
- The demo video is hosted on Google Drive, not committed (16 MB): [3-minute
  walkthrough](https://drive.google.com/file/d/1B7UVmxnYJnpzMRc9l0bV6gDgKVqWfvh1/view?usp=sharing).
- RUSD cannot be demonstrated until the Stable++ faucet is fixed.
- No license file yet.

