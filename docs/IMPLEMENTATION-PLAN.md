# Implementation Plan (validated)

> **Status:** authoritative plan. Supersedes [`02-PLAN.md`](02-PLAN.md), which was written from product
> intent and contains protocol assumptions that did not survive review.
>
> **Validation rule:** a technical statement is only allowed here if it is backed by a Fiber/CKB doc
> link, the v0.10.1 source, or a recorded run in [`evidence/`](evidence). Where something is still
> unverified it is marked **UNVERIFIED** and cannot be built on.
>
> Targets Fiber Network Node **v0.10.1** and **CKB testnet (Pudge)**.

## 1. Scope

**Product.** Handoff is escrow for in-person resale: a seller publishes an item with photos and a
meetup, a buyer locks funds in a Fiber hold invoice, inspects the item, then releases or cancels.

**In scope (MVP).** One closed loop — list → hold invoice → pay → inspect → release/cancel — with a
server-side merchant node, testnet settlement, photo uploads, and a documented demo path.

**Out of scope, and why:**

| Not building | Reason |
|---|---|
| Marketplace, chat, shipping, arbitration | Dilutes the single loop; no protocol dependency |
| Buyer wallet paying in-browser | Requires a browser Fiber node, a WSS peer, a funded channel and an announced merchant node (§7). Not a UI feature |
| Seller payout to their own wallet | Needs a route from the merchant node to the seller's node; self-payment is disabled by default (`allow_self_payment`, [Payment API](https://www.fiber.world/docs/api-reference/payments/payment)) |
| RUSD as the demo asset | Stable++ faucet is broken (evidence: `2026-12-04-rusd-blocked.md`); CKB is used and disclosed |
| Mainnet | Testnet only; no audit, no custody model |

## 2. Protocol facts this plan depends on

| # | Fact | Source | How it is satisfied |
|---|---|---|---|
| F1 | A Fiber payment is sent by a **node**, not by a wallet signature | [WASM node guide](https://www.fiber.world/docs/build/sdk/wasm-node): "If you want to send or receive payments over Fiber … you need a node" | The app calls a payer node's RPC (`send_payment`) |
| F2 | Payments and settlements are **off-chain**; CKB is used to open/close a channel and to enforce disputes | [How Fiber Network Works](https://www.fiber.world/docs/how-it-works) | No per-payment CKB transaction is built |
| F3 | A channel must be **public** to be advertised and to forward TLCs; `public` defaults to `true` | [Channel API](https://www.fiber.world/docs/api-reference/channels/channel) | The merchant channel is public |
| F4 | A payment succeeds only if **every hop has usable liquidity in the right direction**; capacity alone is not enough | [Understanding Fiber Liquidity](https://www.fiber.world/docs/concept/liquidity/overview) | Channel sizing and preflight; `INSUFFICIENT_LIQUIDITY` surfaced |
| F5 | `new_invoice` takes `amount` (u128 hex, base units), `currency` (network: `Fibt`), `payment_hash` **xor** `payment_preimage`, `expiry` in **seconds**, `final_expiry_delta` in **milliseconds**, optional `udt_type_script` | [Invoice API](https://www.fiber.world/docs/api-reference/payments/invoice) | Hold invoice uses `payment_hash` only, `expiry=900s`, `final_expiry_delta=86,400,000 ms` |
| F6 | `final_expiry_delta` in 0.10.1 accepts **9,600,000 ms - 14 days** | Invoice API (same page) | 24 h is inside the range |
| F7 | `cancel_invoice` is allowed in `Open`, `Received` and `Expired`; cancelling a held invoice rejects its TLCs | Invoice API | Cancel works on `HELD` orders (verified on testnet) |
| F8 | `settle_invoice` returns `{}`; the invoice becomes `Paid` and the payer's payment `Success` | Invoice API | Client ignores the body; polls `get_invoice` |
| F9 | `send_payment` takes `invoice`, optional `amount`, `max_fee_amount` (shannons), `timeout` (**seconds**), `udt_type_script`; status flows `Created -> Inflight -> Success/Failed` | [Payment API](https://www.fiber.world/docs/api-reference/payments/payment) | Explicit `max_fee_amount` (1 % cap) and `timeout` (90 s) |
| F10 | The **receiver** node has no sender session; `get_payment` there can fail | Verified by run (`2026-12-04-code-review.md`) and implemented in the mock | `HELD` is driven by the invoice; sender status is read from the payer |
| F11 | `list_channels` returns balances and `state.state_name`; the channel's asset decides the unit | [Channel API](https://www.fiber.world/docs/api-reference/channels/channel) | `/api/fiber/status` filters channels by the configured asset |
| F12 | RUSD is a UDT with **8 decimals**; CKB also has 8 decimals but the units are different | [Transfer Stablecoins](https://www.fiber.world/docs/quick-start/transfer-stablecoin) | `decimals: 8` for both; RUSD type script supplied by config |
| F13 | Invoice currency is the **network**, testnet = `Fibt` | Transfer Stablecoins guide; [CKB Networks](https://docs.nervos.org/docs/getting-started/ckb-networks) | Currency derived from `node_info.chain_hash`, not hardcoded |
| F14 | A browser wallet can only sign CKB transactions/messages; browser channel funding uses `open_channel_with_external_funding` + `submit_signed_funding_tx` | Channel API; [WASM node guide](https://www.fiber.world/docs/build/sdk/wasm-node) | Wallet phase is scoped as funding, not payments (§7) |
| F15 | A browser Fiber node needs cross-origin isolation and a remote **`/ws/` or `/wss/`** peer; browsers cannot open raw TCP | WASM node guide | Blocks in-browser payments today (§7) |
| F16 | `fiber-checkout` requires the **backend** to verify `Paid`; a browser callback is not a receipt | [fiber-checkout](https://www.fiber.world/docs/build/community-sdk/fiber-checkout) | Release/complete is server-verified, never from UI state |
| F17 | A cooperative close (`shutdown_channel`, `force: false`) settles the final balance on-chain | Channel API; [JS SDK](https://www.fiber.world/docs/build/sdk/js) | Documented as the only on-chain settlement point in the normal flow |

---

## 3. Architecture

```mermaid
flowchart LR
    subgraph Browser
        UI["Next.js UI<br/>design/"]
    end
    subgraph App["Handoff server"]
        API["app/api/*"]
        DOM["lib/domain<br/>orders · fees · uploads"]
        FIB["lib/fiber<br/>typed JSON-RPC"]
        DB[("data/db.json<br/>data/uploads")]
    end
    subgraph Fiber["FNN v0.10.1 (CKB testnet)"]
        ESC["Merchant node :8227"]
        PAY["Payer node :8237"]
    end
    CKB["CKB testnet"]

    UI --> API --> DOM
    DOM --> FIB
    DOM --> DB
    FIB --> ESC
    FIB --> PAY
    ESC <-->|"public channel"| PAY
    ESC --> CKB
    PAY --> CKB
```

Trust model: the merchant node is platform-hosted, so the MVP is **custodial on testnet**; this is
disclosed in the UI and docs. The buyer's funds are locked by the invoice, not by the platform's
discretion, and release requires the buyer's action.

## 4. Domain model and state machine

**Handoff** — id, title, description, price (base-unit string), asset (`CKB` | `RUSD`), images
(2-6 upload references), meetup window, location, status `OPEN | RESERVED | SOLD | CANCELLED`.

**Order** — id, handoffId, buyer label/address, amount, fee, asset, invoice address, payment hash,
preimage (**server only**), invoice/payment status, timestamps, `payoutInvoice` (reserved, unused).

**Server state machine** (authoritative; matches F10):

```text
AWAITING_PAYMENT -- invoice Received/Paid --> HELD -- settle --> RELEASED
       |                                        |
       | invoice Expired/Cancelled              +-- cancel --> CANCELLED
       +---------------------------------------------------> EXPIRED
```

Rules, each tied to a fact:

- `HELD` requires `get_invoice = Received` (or `Paid`). The sender's `get_payment` is display-only (F10).
- `EXPIRED` is written only after the node confirms the invoice can no longer be paid; if the invoice
  raced into `Received`, the order becomes `HELD` instead.
- Settlement is confirmed by polling `get_invoice = Paid`; it is off-chain (F2, F8).
- The preimage never appears in an API response (`lib/domain/order-view.ts`, tested).

## 5. Payment flows

1. **Create order** — generate a 32-byte preimage, `payment_hash = sha256(preimage)`, call
   `new_invoice` (F5, F6) with the derived `Fibt` currency (F13) and the asset's `udt_type_script` when
   the asset is a UDT (F12).
2. **Pay** — the payer node calls `send_payment` with the invoice, `max_fee_amount` and `timeout`
   (F9). A failure caused by channel balances surfaces as `INSUFFICIENT_LIQUIDITY` (F4).
3. **Observe** — read `get_invoice` on the merchant node; read `get_payment` on the payer for display
   only (F10).
4. **Release** — `settle_invoice(payment_hash, preimage)`, then poll until `Paid` (F8).
5. **Cancel** — `cancel_invoice`, allowed while the invoice is `Received` (F7).
6. **Expiry** — cancel the invoice if still payable; otherwise record `EXPIRED`.
7. **Payout (not implemented)** — the merchant node would `send_payment` to a seller invoice. This
   needs a route to the seller's node and is blocked by self-payment being off by default; it is a
   separate phase, not a UI toggle.

## 6. Wallet phase (design, not yet built)

**Wallet role: identity and channel funding, not payment.** A JoyID/CCC wallet signs CKB transactions
(F14); the payment itself is made by a Fiber node (F1).

| Phase | Deliverable | Gate |
|---|---|---|
| W0 | CCC React connector, JoyID sign-in, buyer address stored on the order and shown in the receipt | Connect/disconnect works; address format validated; no payment claim |
| W1 | Browser Fiber node via `@nervosnetwork/fiber-js` 0.10.1, isolation headers, WASM served as `application/wasm` (F15) | `crossOriginIsolated === true`; node starts and reports `nodeInfo()` |
| W2 | Peer connection over `/wss/`, channel via `open_channel_with_external_funding`, JoyID signs, `submit_signed_funding_tx` (F14) | Channel reaches `ChannelReady` from a browser-funded channel |
| W3 | Browser node pays the merchant invoice; backend verifies `Paid` (F16) | One browser-paid hold invoice settles; hash recorded |

Prerequisites for W1-W3 that do not exist today: a WSS-reachable peer, a publicly announced merchant
node, and funded channel liquidity. Until then, the demo payer remains the only working payer and the
UI must keep labelling it as a platform node.

## 7. Hosting and topology

- **Merchant node:** publicly reachable, `announced_addrs` set, **public channel** (F3), enough inbound
  liquidity for the demo amounts (F4).
- **Payer node:** funded, channel with outbound liquidity toward the merchant (F4).
- **App:** long-running Node process, persistent `DATA_DIR` (`db.json` + `uploads/`), TLS, RPC tokens
  in a secret manager.
- **Browser node (future):** HTTPS page with COOP/COEP or DIP headers; `/wss/` peer (F15).

---


## 8. Phases, gates, and what is actually done

| Phase | Deliverable | Gate | Status |
|---|---|---|---|
| P0 | Docs, open questions, protocol facts | Each fact cited | Done |
| P1 | Escrow engine on mock Fiber, unit tests | Mock E2E: release, cancel, expiry | Done |
| P2 | Product loop in the UI | 58-step flow suite green | Done |
| P3 | Real FNN v0.10.1 testnet, CKB rail | Real settle and refund through the API | Done (evidence `2026-12-04-final-e2e.md`) |
| P4 | Listing photos, 2-6 per listing | Upload/serve/min-2 tested on mock and real | Done (`2026-12-04-listing-photos.md`) |
| P5 | Accessibility and responsive pass | 8-16 widths, contrast, focus, targets | Done |
| P6 | Demo data consistency | Seed listings carry two photos like new ones | Done — `scripts/seed.ts` uploads two per listing; `npm run seed` verified |
| P7 | Hosted deployment + public merchant node | Public URL completes the loop | Partial — app hosted on Vercel (`handoff-3.vercel.app`, demo rail + KV store); a public Fiber node is still open |
| P8 | Demo walkthrough recording | 3-minute video, real payment on camera | **Open** |
| P9 | Wallet identity (W0) | Connect + address on order | Done — CCC connector (JoyID, OKX, UniSat…), address validated, stored and shown on the receipt; payments unchanged — see `evidence/2026-12-07-wallet-identity.md` |
| P10 | Browser payments (W1-W3) | Browser-funded channel pays an invoice | **Blocked** on WSS peer + public merchant (§6) |

P6-P9 are the path to "submission-ready"; P10 is post-hackathon unless the infrastructure appears.

## 9. Validation matrix

Every protocol assumption, its source, and its state. "Verified" means a doc statement, a source-level
check, or a recorded run — not an inference.

| Assumption | Source | State |
|---|---|---|
| Payment requires a node | WASM node guide (F1) | Verified |
| Settlement off-chain; CKB on open/close | How Fiber works (F2) | Verified |
| Public channel required for routing | Channel API (F3) | Verified; our first channel was private and broke after restart |
| Directional liquidity limits payments | Liquidity overview (F4) | Verified; produced `max outbound liquidity 0` |
| Invoice units/fields/bounds | Invoice API (F5, F6) | Verified |
| Cancel allowed on `Received` | Invoice API (F7) | Verified on testnet |
| Settle returns `{}` | Invoice API (F8) | Verified |
| `send_payment` units/defaults | Payment API (F9) | Verified |
| Receiver has no sender session | Run + source (F10) | Verified |
| Channel status shape | Channel API (F11) | Verified |
| RUSD 8 decimals, `Fibt` currency | Stablecoin guide (F12, F13) | Verified |
| Wallet signs funding, not payments | Channel API + WASM guide (F14) | Verified |
| Browser node needs WSS + isolation | WASM guide (F15) | Verified; not satisfied locally |
| Backend must verify `Paid` | fiber-checkout (F16) | Implemented |
| Close is the on-chain settlement point | Channel API + JS SDK (F17) | Verified |

**Still unverified, cannot be built on:**

- Whether a public testnet node will accept a browser-funded channel at the current amounts.
- Real-testnet invoice expiry behaviour end to end (only the mock path is exercised).
- Seller payout routing to an arbitrary seller node.

## 10. Risks with factual basis

| Risk | Basis | Mitigation |
|---|---|---|
| Private channel loses routing after restart | Observed: `max outbound liquidity 0`; F3 | Always open public channels; re-verify after node restart |
| Liquidity runs out mid-demo | F4 | Size the channel for 10x the demo amount; preflight in `/api/fiber/status` |
| Merchant node unreachable from outside | F15 and current local topology | Host on a VPS with an announced address before claiming a live demo |
| RUSD still blocked | Faucet error 26 (evidence) | CKB rail, disclosed; keep `smoke:rusd` ready |
| Browser wallet promised but not payable | F1, F14, F15 | Wallet phase stays W0 until W1-W3 gates pass |
| Stale docs contradict code | `02-PLAN` M4 and `REFERENCE` §6 predate ADR-012 | Corrected in this plan; old docs marked superseded |

## 11. Definition of done (corrected)

**Working prototype (true today).**

- Seller lists an item with photos and a meetup window.
- Buyer pays a real testnet hold invoice from a Fiber node.
- `HELD` follows the invoice; release settles; cancel refunds; expiry re-opens.
- UI shows real state and the Fiber panel.
- Repository, docs and evidence are consistent and linked.

**Submission-ready (not yet).**

- A hosted URL exists and completes the loop, or the submission states local-only and the video
  shows the real payment.
- Demo data seeded with two-photo listings.
- 3-minute video recorded and uploaded.
- Team, audience, market and GTM sections written without invented traction.
- RUSD either restored or the CKB substitution stated in the submission text.

**Complete product (not close).**

- Buyer pays from their own wallet (W1-W3), seller receives a payout, public routing, durable
  database, auth and rate limits, real users.

## 12. Corrections to earlier documents

The old plan (`02-PLAN.md`) is kept for history but is wrong in these places:

| Old statement | Why it is wrong | Now |
|---|---|---|
| "HELD requires invoice Received **and** payment Inflight/Success" | The merchant node has no sender session (F10); ADR-012 already changed the rule | `HELD` on `Received/Paid` |
| "M4: real RUSD invoice paid, settled, payout sent" | RUSD faucet blocked; payout not implemented | CKB settle + refund; payout is a separate phase |
| "settle" described as on-chain settlement | Settlement is off-chain; only channel close is on-chain (F2, F17) | Corrected wording |
| "No auth provider" as a blanket MVP rule | A wallet phase is planned and needs an auth-like connector | No auth in the core loop; wallet phase separate |
| Roadmap: "add a browser wallet so buyers are not dependent on the demo payer" as one item | Wallet cannot pay without a browser node, WSS peer and funded channel (F1, F14, F15) | Split into W0-W3 with gates |

`REFERENCE.md` §6 carried the same stale `HELD` rule and an ambiguous "paid (or credited)" line; both
are updated to match this plan.

