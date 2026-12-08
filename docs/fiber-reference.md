# Fiber integration reference (v0.10.1)

> Everything here is verified against **Fiber v0.10.1 source** or official docs.
> If a line says **UNKNOWN**, it is not verified — do not code it. Verify it on testnet first
> and record the result in `evidence/`.

---

## 1. Network and endpoints

- **Testnet**, FNN **v0.10.1**.
- JSON-RPC 2.0 over HTTP POST to `http://127.0.0.1:8227` (default RPC). P2P is `8228`.
- Auth: optional Biscuit token. Header `Authorization: Bearer <token>`. Never expose the RPC publicly.
- Request shape: `{ "jsonrpc": "2.0", "id": 1, "method": "node_info", "params": [] }`.
- Object params go in a **single-element array**: `params: [{ ... }]`.
- Success: `{ "jsonrpc": "2.0", "id": 1, "result": ... }`. Error: `{ "error": { "code", "message" } }`.

Testnet public relays (from Network Resources):

| Name | Pubkey (prefix) | TCP | WSS | Min channel |
|---|---|---|---|---|
| bottle | `02b6d4e3ab86a2ca2fad6fae0ecb2e1e559e0b911939872a90abdda6d20302be71` | `/dns4/bottle.fiber.channel/tcp/8119/p2p/QmXen3eUHhywmutEzydCsW4hXBoeVmdET2FJvMX69XJ1Eo` | `/dns4/bottle.fiber.channel/tcp/443/wss/p2p/QmXen3eUHhywmutEzydCsW4hXBoeVmdET2FJvMX69XJ1Eo` | 500 CKB or 20 RUSD |
| bracer | `0291a6576bd5a94bd74b27080a48340875338fff9f6d6361fe6b8db8d0d1912fcc` | `/dns4/bracer.fiber.channel/tcp/8119/p2p/QmbKyzq9qUmymW2Gi8Zq7kKVpPiNA1XUJ6uMvsUC4F3p89` | `/dns4/bracer.fiber.channel/tcp/443/wss/p2p/QmbKyzq9qUmymW2Gi8Zq7kKVpPiNA1XUJ6uMvsUC4F3p89` | 500 CKB or 20 RUSD |

> Addresses verified from the v0.10.1 Network Resources page on 2026-12-03. Public nodes can change — re-check before use.

Faucets: CKB `https://faucet.nervos.org/` · RUSD `https://testnet0815.stablepp.xyz/faucet`.
Explorer: `https://explorer.nervos.org/aggron` · Dashboard: `https://dashboard.fiber.channel/nodes`.

---

## 2. Asset and amount rules

- `Currency` is the **network**, not the asset: `Fibb` (mainnet), `Fibt` (testnet), `Fibd` (devnet).
  We derive it from `node_info.chain_hash` instead of hardcoding `Fibt`:
  mainnet `0x92b197aa…d0e5`, testnet `0x10639e08…f9606`, anything else is dev
  (`lib/fiber/chain.ts`, mirroring `crates/fiber-lib/src/ckb/contracts.rs:176-185`).
- **RUSD is a UDT**, identified by its **type script** (`udt_type_script`) on invoices, payments, and channels.
- RUSD has **8 decimals**: `1 RUSD = 100_000_000` base units. Confirmed by the Fiber stablecoin guide
  ("This Testnet RUSD has 8 display decimals … 100000000 = 1 RUSD") and by the Stable++
  faucet cell: `55,206,000,000,000` base units decodes to `552,060.00000000` RUSD.
- RPC amounts are **u128 hex strings** (`0x…`): `1 RUSD = 0x5f5e100`, `20 RUSD = 0x77359400`.
- CKB also has 8 decimals (shannons: `1 CKB = 100_000_000`). Verified on-chain: the 500 CKB
  channel funded `0xba43b7400 = 50,000,000,000` shannons.
- `Hash256` = 32-byte, `0x`-prefixed hex.
- **One asset per deployment.** A Fiber payment is single-asset end to end: the invoice
  "contains the asset type" and a sender can only route it over channels funded in that
  asset (swaps need "a channel path with sufficient liquidity"). Handoff therefore pins the
  asset with `DEMO_ASSET` and enforces it in `createOrder` (`assertAssetMatchesConfig`):
  a listing stamped with another asset gets `409 CONFLICT`, never an invoice.
  See `evidence/2026-12-05-asset-guard.md`.
- **Do not hardcode the RUSD script.** Copy the exact JSON from the v0.10.1 testnet config or the official RUSD tutorial. Mock mode uses a clearly fake placeholder.
- **Invoice-free payments (keysend).** `send_payment` with `keysend: true` takes a
  `target_pubkey` and `amount` and generates a random hash
  (`fiber-json-types/src/payment.rs:178,225`). Verified on real testnet: three 1 CKB
  ticks, `Success`, fee `0x0` over a direct hop. Meter mode is built on this.
- **One-way channels cost 100 CKB per side.** `open_channel.one_way` exists
  (`channel.rs:110`), but the funding floor is `10000000000` shannons for the opener **and**
  for `accept_channel` (`fiber/config.rs:183-198`). The docs' "the acceptor does not
  contribute any funds" does not hold in 0.10.1, so meter mode reuses a ready channel
  instead. See `evidence/2026-12-05-meter-mode.md`.
- **`state_flags` is a string, not an array.** `ChannelState` is
  `#[serde(tag = "state_name", content = "state_flags")]` (`channel.rs:382`), so flags
  serialize as `"OUR_INIT_SENT|INIT_SENT"` and `ChannelReady`/`Stale` omit the field
  entirely. Requiring an array made `list_channels` throw once any channel was mid-open.
- **Fees are explicit.** `send_payment` defaults to `max_fee_rate` 5 per thousand (0.5%)
  with no absolute cap (`payment.rs:209`), so both rails send `max_fee_amount` derived
  from `PAYER_MAX_FEE_BPS` and a `timeout` in seconds. Full audit:
  `evidence/2026-12-05-fiber-api-audit.md`.

### Units verified against the v0.10.1 docs

| Field | Unit | Documented bound | Our value |
|---|---|---|---|
| `new_invoice.expiry` | **seconds** | — | `900` (0x384) |
| `new_invoice.final_expiry_delta` | **milliseconds** | 0.10.1 accepts **9,600,000 ms (160 min) – 14 days** | `86,400,000` (24 h) |
| `send_payment.timeout` | **seconds** | — | `90` (configurable) |
| `send_payment.max_fee_amount` | shannons / UDT base units | — | 1% of amount (`PAYER_MAX_FEE_BPS`) |
| `send_payment.max_fee_rate` | per thousand | default 5 (0.5%) | not sent (we cap with `max_fee_amount`) |
| `list_channels.local_balance` | channel asset base units | — | formatted with 8 decimals |

`new_invoice` payment identity: **either** `payment_preimage` **or** `payment_hash`; if both are
absent FNN generates a random preimage. We always pass `payment_hash` — that is what makes the
invoice a **hold invoice** (`crates/fiber-json-types/src/invoice.rs:119-152`).

---

## 3. Methods we use

| Method | Params (inside `[{…}]`) | Result | Use |
|---|---|---|---|
| `node_info` | `[]` | version, pubkey, channel_count, peers_count | health/status |
| `new_invoice` | `amount`, `currency`, `description?`, `payment_hash?`, `payment_preimage?`, `expiry?`, `final_expiry_delta?`, `udt_type_script?`, `hash_algorithm?`, `allow_mpp?`, `allow_trampoline_routing?` | `{ invoice_address, invoice }` | create hold invoice |
| `get_invoice` | `payment_hash` | `{ invoice_address, invoice, status }` | poll invoice |
| `settle_invoice` | `payment_hash`, `payment_preimage` | `{}` | capture |
| `cancel_invoice` | `payment_hash` | `GetInvoiceResult` | refund/release |
| `send_payment` | `invoice?` **or** `target_pubkey` + `amount` + `keysend?`, plus `udt_type_script?`, `max_fee_amount?`, `max_fee_rate?`, `timeout?` | payment result | pay invoice / payout |
| `get_payment` | `payment_hash` | payment result | poll payment |
| `list_channels` | `{}` | channels (local/remote balance, state) | liquidity check |
| `connect_peer` | `address` + `save?` **or** `pubkey` + `addr_type?` | `{}` | connect relay |
| `open_channel` | `pubkey`, `funding_amount`, `public?`, `one_way?`, `funding_udt_type_script?`, … | `{ channel_id }` | open channel |

Field-level notes (from `fiber-json-types`):

- `NewInvoiceParams.amount`: `u128` hex, required.
- `NewInvoiceParams.expiry`: `u64` hex **seconds** (time allowed to pay).
- `NewInvoiceParams.final_expiry_delta`: `u64` hex **milliseconds**. The RPC validates it
  against `MIN_TLC_EXPIRY_DELTA` (= 1 commitment epoch × 4h × 2/3 = **9,600,000 ms**) and
  `MAX_PAYMENT_TLC_EXPIRY_LIMIT` (14 days) — see `fiber-lib/src/rpc/invoice.rs:242-252`.
  The struct doc comment says "minimal value is 16 hours"; the code that rejects the
  request uses 9,600,000 ms. This app sends 24h, which satisfies both readings.
- `NewInvoiceParams.hash_algorithm`: `"ckb_hash"` (default) or `"sha256"` (serde snake_case).
- `NewInvoiceParams.payment_hash` and `payment_preimage` are mutually exclusive. For a hold
  invoice, set `payment_hash` only.
- `send_payment` with `keysend: true` needs `target_pubkey` + `amount` and generates a
  random hash; supplying `payment_hash` alongside `keysend` is **rejected** by FNN 0.10.1
  (`InvalidParameter: "keysend payment should not have payment_hash"`), verified live. Meter
  mode therefore lets the node choose the hash and guards the "dispatched but unconfirmed"
  case by re-reading the channel balance.
- `CkbInvoiceStatus`: `Open`, `Cancelled`, `Expired`, `Received`, `Paid`.
- `PaymentStatus`: `Created`, `Inflight`, `Success`, `Failed`.
- `ChannelState` is `#[serde(tag = "state_name", content = "state_flags")]`, so
  `state_flags` is a pipe-joined **string** when present and absent for
  `ChannelReady`/`Stale` (`channel.rs:382`).
- `GetPaymentCommandResult.failed_error` is the machine-readable failure reason; surface a
  mapped message.

### Channel ops (scripts and manual runs, not app routes)

| Method | Notes |
|---|---|
| `connect_peer` | `{ address, pubkey, save }` before opening a channel |
| `open_channel` | `{ pubkey, funding_amount, public, one_way?, funding_udt_type_script? }`. Funding floor is 10,000,000,000 shannons (100 CKB). |
| `accept_channel` | `{ temporary_channel_id, funding_amount }` when the peer does not auto-accept; also ≥100 CKB |
| `shutdown_channel` | `{ channel_id, force? }` cooperative close |
| `abandon_channel` | `{ channel_id }` drop a channel that never funded |

---

## 4. Hold invoice lifecycle

```
new_invoice(payment_hash, hash_algorithm="sha256", expiry=900, final_expiry_delta=24h)
        │
        ▼
buyer send_payment(invoice)
        │
        ├── payment: Created → Inflight
        └── invoice: Open → Received        ← funds locked, not captured
                 │
                 ├── settle_invoice(payment_hash, preimage)
                 │       → invoice: Paid
                 │       → payment: Success
                 │
                 └── cancel_invoice(payment_hash)
                         → invoice: Cancelled
                         → payment: Failed

if not paid by `expiry` → invoice: Expired
```

Rules:

- Create with `payment_hash` and **no preimage**; keep the preimage server-side.
- Order becomes `HELD` when the **invoice is `Received`** and the payer's payment is **`Inflight` or `Success`**. On a hold invoice the payer stays `Inflight` during the decision window; `Success` arrives only after `settle_invoice`. (Verified by the mock E2E and the official hold-invoice tutorial.)
- `settle_invoice` needs the exact preimage; a wrong preimage fails.
- `final_expiry_delta` is the maximum hold. For a meetup, set **24–48h**; ensure it exceeds the meetup window + grace.
- **Cancel after `Received` is supported** (verified on real testnet): `cancel_invoice` on a
  held invoice returns `Cancelled`, so the refund path needs no settle-and-refund fallback —
  `evidence/2026-12-04-real-testnet.md`.
- **Payer status after cancel** moves to `Failed`, not stuck `Inflight` — same run.

## 5. Channels and liquidity

**Connect + open (native node):**

```
connect_peer  { address: "/dns4/bottle.fiber.channel/tcp/8119/p2p/QmXen…", save: true }
open_channel  { pubkey: "02b6d4e3…", funding_amount: "0x…", public: true }
```

- Minimum channel: **500 CKB or 20 RUSD**.
- A V2 CKB channel reserves **100 CKB per side** (99 CKB commitment cell + 1 CKB shutdown fee). 500 CKB funding → 400 CKB spendable; a 499 CKB request is rejected.
- **Inbound liquidity:** a new channel has balance on your side. To receive, send a small payment to the relay first (keysend) to move balance to the remote side.
- **RUSD channel:** pass `funding_udt_type_script` with the exact RUSD script. Then shift some RUSD to the relay to create inbound capacity.
- **Roles for the demo:**
  - Escrow node: needs **inbound RUSD** (to receive the buyer's hold) and **outbound RUSD** (to pay the seller).
  - Payer node: needs **outbound RUSD**.
  - Seller payout: optional Fiber invoice; the escrow node pays it after settle.
- Verify `list_channels` shows `state.state_name = "ChannelReady"` and enough `remote_balance` (for receiving) / `local_balance` (for paying out).
- A peer connection does **not** prove channel-version compatibility. Verify 0.10.x V2 support.

Testnet relays: `bottle` and `bracer`, TCP 8119 / WSS 443, minimum 500 CKB or 20 RUSD.
**Demo size:** use **0.5 CKB** for the item (the CKB rail is what ships; see ADR-015).
Testnet faucet/liquidity is limited; the flow is the same at any size.

---

## 6. Failure modes

| Symptom | Likely cause | Detection | Handling | User message |
|---|---|---|---|---|
| `connection refused` | Node down / wrong URL | `node_info` fails | 503 `FIBER_UNAVAILABLE` | "Payment rail unavailable. Try again." |
| HTTP 503 via proxy | `NO_PROXY` not set | local requests proxied | set `NO_PROXY=127.0.0.1,localhost` | — |
| `invoice not found` | Wrong hash or wrong node | `get_invoice` error | 404 | "Payment request not found." |
| `invoice expired` | Not paid in time | status `Expired` | order `EXPIRED`, reopen handoff | "The hold expired. Create a new one." |
| Insufficient liquidity | Remote balance too low | `send_payment` error / `list_channels` | 409 `INSUFFICIENT_LIQUIDITY` | "Not enough liquidity to lock funds." |
| No route | Graph/liquidity gap | `send_payment` error | 409 | "No payment route. Try again later." |
| Payment `Failed` | Route/HTLC failure | `get_payment.failed_error` | map reason | "Payment failed. Nothing was captured." |
| Settle fails | Wrong preimage / not `Received` | RPC error | log, retry once, alert | "Could not release. Support will check." |
| Cancel after `Received` | Supported in v0.10.1 — verified on testnet | `cancel_invoice` result | none; the invoice reads `Cancelled` and the payer `Failed` | — |
| RPC timeout | Node busy/network | `AbortSignal` | no blind retry on mutations | "Timed out. Check status." |
| Wrong UDT/currency | Invoice/payment mismatch | validate before send | 422 | "Asset mismatch." |
| Peer connected but `Init` missing | No announced address / relay handshake | RPC "Peer's feature not found, waiting for Init" | set unique `announced_node_name` + reachable `announced_addrs`; test local pair | "Peer not ready yet." |

> **Real testnet finding (2026-12-04):** with v0.10.1 on Windows, `bottle`/`bracer` accepted TCP but never completed Fiber `Init` (no announced public address). A local two-node channel worked after setting unique node names and loopback announced addresses. See `docs/evidence/2026-12-04-real-testnet.md`.

---

## 7. Security and operations

- Bind RPC to `127.0.0.1`; never expose it. If remote, use a Biscuit token and a private network.
- Back up `fiber/store` and `ckb/key`. Losing channel state can lose funds. Stop the node before upgrades.
- Testnet only. Never use mainnet keys.
- Log method, duration, and error code — never preimages or tokens.
- Separate ports for escrow and payer nodes: `8227` and `8237`; P2P `8228` and `8238`.
- Keep the escrow node on a VPS, not a laptop.

---

## 8. Demo rail contract

`lib/fiber/demo-rail.ts` implements the methods above with in-memory state, and
`scripts/mock-fiber.ts` serves the same logic over HTTP for `npm run mock:fiber`. Both run
the identical code, so the hosted demo (`FIBER_RPC_URL=demo`) and the local simulator
cannot drift apart.

- `send_payment` to a known invoice → payment `Inflight` (on the **payer**), invoice `Received`.
- `get_payment` on the **merchant** node for an incoming hold returns
  `Payment session not found`, exactly like FNN; the app reads the payer for display.
- `settle_invoice` with the correct preimage → payment `Success`, invoice `Paid`.
- `cancel_invoice` (allowed in `Open`, `Received`, `Expired`, per the v0.10.1 docs) → payment `Failed`, invoice `Cancelled`.
- Unpaid past `expiry` → invoice `Expired`.
- `node_info` reports the testnet genesis `chain_hash`; `list_channels` returns `funding_udt_type_script: null`.
- **Validate `sha256(preimage) == payment_hash`** to catch bugs.
- Mock is development-only. The demo recording must show a **real testnet** payment.

---

## 9. Verification checklist (run in order)

1. `node_info` → version `0.10.1`, pubkey present.
2. `list_channels` → `ChannelReady`, remote RUSD ≥ demo amount.
3. `new_invoice` with `payment_hash` (no preimage) → invoice address.
4. Payer `send_payment` → `get_payment = Inflight`; escrow `get_invoice = Received`.
5. `settle_invoice` with preimage → invoice `Paid`; payment `Success`.
6. Repeat with `cancel_invoice` → invoice `Cancelled`; payment `Failed`.
7. Unpaid past expiry → invoice `Expired`.
8. Record every command/result in `docs/evidence/` (create when testing starts).

---

## UDT rail (testnet cWBTC)

Fiber carries UDTs when both nodes whitelist the token and a channel is funded with it. Verified on
v0.10.1 (`evidence/2026-12-07-cwbtc-udt-rail.md`):

| Fact | Value |
|---|---|
| Token | cWBTC, 8 decimals, faucet `https://faucet-cwbtc.ckb.dev` (100 per claim, no CAPTCHA) |
| Type script | `0x25c29dc3…75bb` type, args `0x9a108653…00000000` |
| Cell dep | `0xbf6fb538…7f5f:0`, `dep_type: code` |
| Node config | `ckb.udt_whitelist` entry on **both** nodes, `auto_accept_amount: 1000000000` (10 cWBTC) |
| Channel | `open_channel` with `funding_udt_type_script`; a standard V2 token channel reserves 185 CKB per side |
| Invoice | `udt_type_script` on `new_invoice` **and** `send_payment`; `currency` stays `Fibt` (the chain, not the token) |
| Amounts | Base units as hex: `0x5f5e100` = 1 cWBTC |

`RUSD` in this repo is only a config alias for the same rail; the Stable++ token itself is still
unusable because its faucet rejects transfers with contract error 26.

---

## Sources

- RPC overview: https://www.fiber.world/docs/api-reference
- Payment module: https://www.fiber.world/docs/api-reference/payment
- Hold invoice tutorial: https://www.fiber.world/docs/build/hold-invoice
- RUSD tutorial: https://www.fiber.world/docs/build/rusd-payment
- Network resources: https://www.fiber.world/docs/quick-start/network-resources
- `fiber-json-types` (v0.10.1): https://github.com/nervosnetwork/fiber/tree/v0.10.1/crates/fiber-json-types/src
  - `invoice.rs` — `NewInvoiceParams`, statuses
  - `payment.rs` — `send_payment`, `get_payment`, `PaymentStatus`
  - `channel.rs` — `OpenChannelParams`, channel state
- `fiber-lib` RPC traits: https://github.com/nervosnetwork/fiber/tree/v0.10.1/crates/fiber-lib/src/rpc

