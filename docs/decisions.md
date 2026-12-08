# Decisions (ADR log)

> One decision per entry: date, status, decision, context, consequences. IDs are stable and
> cited from the code and the docs; entries that no longer apply were removed rather than
> renumbered.

## ADR-002 — Stack: Next.js + TypeScript + Tailwind

- **Date:** 2026-12-03
- **Status:** accepted
- **Decision:** Next.js App Router, TypeScript strict, Tailwind. Node 24 / npm 11.
- **Context:** Fast UI, API routes in one deployable, strong typing, no separate backend needed for the MVP.
- **Consequences:** One process to deploy. Domain logic must stay out of components (see `03`).

---

## ADR-003 — JSON file store for the MVP

- **Date:** 2026-12-03
- **Status:** accepted
- **Decision:** Persist to `data/db.json` behind a repository interface. No SQLite/Postgres in the MVP.
- **Context:** Native SQLite builds are a Windows risk; the hackathon needs zero-friction setup and a reliable demo.
- **Consequences:** Single-process only; atomic writes (temp + rename) and a write queue are required. Postgres migration is a later swap behind the same interface.

---

## ADR-004 — Mock Fiber node for local development

- **Date:** 2026-12-03
- **Status:** accepted
- **Decision:** Ship `lib/fiber/demo-rail.ts` (in-process) plus `scripts/mock-fiber.ts` (HTTP wrapper) implementing the v0.10.1 JSON-RPC shapes; use them for UI and integration tests.
- **Context:** Real FNN setup (keys, faucet, channels, liquidity) blocks UI work and makes tests flaky.
- **Consequences:** Fast iteration; must validate preimages and state transitions. **The demo recording must show a real testnet payment.**

---

## ADR-005 — Platform-hosted escrow node (custodial MVP)

- **Date:** 2026-12-03
- **Status:** accepted (disclosed)
- **Decision:** The platform operates the escrow/merchant FNN node in the MVP. Seller proceeds are held/credited by the platform until payout.
- **Context:** Requiring each seller to run a node kills onboarding in 2 weeks.
- **Consequences:** Custodial risk and regulatory questions in production. Mitigations: testnet only, explicit disclosure, roadmap to per-seller nodes or scoped access (Clasp/FiberPass).

---

## ADR-007 — Hold invoice with sha256 and a 24–48h final expiry

- **Date:** 2026-12-03
- **Status:** accepted
- **Decision:** Create hold invoices with `payment_hash` (no preimage), `hash_algorithm: "sha256"`, `expiry` ≈ 900s, `final_expiry_delta` = 24–48h.
- **Context:** `final_expiry_delta` supports 16h–14 days (v0.10.1 doc comment), so a meetup hold is feasible.
- **Consequences:** Preimage stays server-side. Cancel-after-`Received` is UNKNOWN — test on day 1; fallback settle+refund.

---

## ADR-008 — One active order per handoff; no disputes in MVP

- **Date:** 2026-12-03
- **Status:** accepted
- **Decision:** A handoff is `OPEN → RESERVED → SOLD` (or back to `OPEN`). Orders have `AWAITING_PAYMENT → HELD → RELEASED | CANCELLED | EXPIRED`.
- **Context:** Scope control; disputes/arbitration need evidence and policy.
- **Consequences:** In-person inspection is the proof. Add `DISPUTED` and an admin flow only if time remains.

---

## ADR-009 — Demo payer node; real wallet later

- **Date:** 2026-12-03
- **Status:** accepted
- **Decision:** The buyer checkout has a "Pay with demo wallet" button backed by a second FNN/mock node. Real Fiber wallet is roadmap.
- **Context:** A one-click walkthrough is needed for demos; normal buyers need a wallet.
- **Consequences:** Disclose the simulated wallet. Do not present it as a real user wallet.

---

## ADR-012 — `HELD` is driven by the invoice, not the sender's payment status

- **Date:** 2026-12-04
- **Status:** accepted
- **Decision:** `invoiceStatus = Received` alone moves an order to `HELD`. The sender-side
  payment status is display-only and is read from the payer node when `DEMO_PAYER` is on.
- **Context:** On real FNN the merchant node has no sender payment session for an incoming
  hold: `get_payment` returns `Created` (or "Payment session not found"), so requiring
  `Inflight`/`Success` left a locked invoice stuck in `AWAITING_PAYMENT`. In production a
  merchant can only ever see its own invoice state anyway.
- **Consequences:** The first real app E2E reached `HELD` on the first sync. Regression
  test added. `releaseOrder` now polls briefly for `Paid` before saving the receipt.
- **Source:** `docs/evidence/2026-12-04-real-app-e2e.md`.

---

## ADR-013 — `DEMO_PAYER` is separate from `DEMO_MODE`

- **Date:** 2026-12-04
- **Status:** accepted
- **Decision:** `DEMO_PAYER` (default true) enabling the in-app payer button is independent of
  how the rail is configured. The rail is chosen by `FIBER_RPC_URL` (`demo` or a URL); `DEMO_MODE`
  only labels the deployment as a demo in `/api/health` and `/api/fiber/status`.
- **Context:** tying the pay button to a "demo mode" flag made it impossible to demo a real
  testnet payment from the product UI.
- **Consequences:** `GET /api/fiber/status` exposes `demoMode`, `demoPayer` and `asset`.
  Set `DEMO_PAYER=false` for a public deployment where buyers pay from their own wallet.

---

## ADR-014 — Fiber channels must be public for durable routing

- **Date:** 2026-12-04
- **Status:** accepted
- **Decision:** The demo merchant channel is opened with `public: true`.
- **Context:** A private channel routed while both nodes were up, but after restarting the
  nodes `send_payment` failed with `Insufficient balance: max outbound liquidity 0`.
  `graph.rs::build_route` reads `get_node_outbounds(source)`, which only contains
  announced channels, so a private channel loses its edge across restarts.
- **Consequences:** Channel announcements are gossiped and survive restarts. `connect_peer`
  must be called before `open_channel` when the peer's features are stale.
- **Source:** `docs/evidence/2026-12-04-real-app-e2e.md`.

---

## ADR-015 — CKB (`Fibt`) is the demo rail; RUSD is deferred

- **Date:** 2026-12-04
- **Status:** accepted
- **Decision:** Build and demo on **CKB (`Fibt`)** testnet. Do not block on RUSD.
- **Context:** The Stable++ RUSD faucet fails every claim with RUSD-contract error 26, including
  a 1 RUSD self-transfer (see `evidence/2026-12-04-rusd-blocked.md`). Project guidance was to
  **use the CKB faucet for now** while the RUSD faucet is fixed. Plan kill-criterion: "No RUSD
  liquidity by 7 Dec → use CKB (`Fibt`) for the demo and disclose."
- **Consequences:**
  - The hosted demo runs `DEMO_MODE=false, DEMO_ASSET=CKB` against real FNN.
  - The product thesis stays stablecoin escrow; the settlement asset on testnet is CKB.
  - `DEMO_ASSET=RUSD` remains supported and `npm run smoke:rusd` is ready, so switching back is a
    config change once the faucet works.
  - The imported design labels amounts RUSD. **Resolved 2026-12-05:** labels now follow
    `DEMO_ASSET` through one source of truth hydrated from `GET /api/health`
    (`evidence/2026-12-05-asset-guard.md`).

---

## ADR-016 — One asset per deployment, enforced at order time

- **Date:** 2026-12-05
- **Status:** accepted
- **Decision:** Handoff serves **one settlement asset per deployment** (`DEMO_ASSET`) and
  refuses (`409 CONFLICT`) to create an order for a listing stamped with a different asset.
- **Context:** A Fiber payment is single-asset end to end. The docs state that the invoice
  "contains the asset type" and that users "perform swaps when a channel path with sufficient
  liquidity exists". The data model already stored `asset` on handoffs and orders, but
  `createHandoff` stamped `DEMO_ASSET` while `createOrder` read `getAssetConfig()` and ignored
  the stored value — so a dataset created under one config and served under another could
  advertise one asset and settle another.
- **Alternatives rejected:**
  - *Buyer picks the asset.* Requires the seller (or an LP) to hold channels in every accepted
    asset, plus swap semantics for the rest. Unverifiable here: RUSD cannot even be funded
    (faucet error 26), so the picker would ship a dead option.
  - *Swap-in-flight.* Correct long-term direction (the documented atomic-swap pattern is two hold
    invoices sharing one payment hash), but it needs a market-making counterparty and a rate fixed
    at lock time. Roadmap, not a UI change.
- **Consequences:**
  - `createOrder` calls `assertAssetMatchesConfig(handoff.asset, config.symbol)` before any RPC,
    so a mismatch never mints an invoice (`lib/domain/orders.ts`).
  - The mention of an asset picker in the roadmap is framed as multi-asset swap support, not as a
    dropdown over assets the deployment cannot settle.

## ADR-017 — Meter mode: invoice-free keysend instead of one-way channels

- **Date:** 2026-12-05
- **Status:** accepted
- **Decision:** ship a metered session mode that pays per unit with **keysend**
  (`send_payment` with `keysend: true`) over an existing ready channel, capped by the
  units the buyer authorises. Do **not** open a `one_way` channel per session.
- **Context:** the hackathon brief lists metered / pay-as-you-go access, and the Fiber
  docs name unidirectional channels as the natural fit for streaming. Both are in 0.10.1:
  `OpenChannelParams.one_way` and `SendPaymentParams.keysend`. Testing on real testnet:
  - keysend works with zero fee over a direct hop (3 ticks, 3 CKB, all `Success`);
  - a one-way channel is refused below 100 CKB, and `accept_channel` also demands
    >= 100 CKB from the **acceptor** (`fiber/config.rs:183-198`), even though the docs
    say the acceptor contributes nothing. A merchant would lock 100 CKB per subscriber.
- **Alternatives rejected:**
  - *One-way channel per subscriber.* 100 CKB per session of merchant capital locked in a
    channel that cannot send back; contradicts the "nothing prepaid" pitch.
  - *Hold invoice per unit.* Each tick would need an invoice, a settle call, and a
    preimage round trip, and partial settlement is not supported.
- **Consequences:**
  - A meter tick is irreversible; the cap is enforced before each tick (`maxTicks`) and
    the session stops itself at the cap.
  - The channel stays open between sessions and is reused; closing is a separate action.
  - Metering requires the platform payer node to have outbound liquidity, which is the
    same constraint the escrow rail already has.
  - Docs corrected in `fiber-reference.md` and `evidence/2026-12-05-meter-mode.md`.

---
