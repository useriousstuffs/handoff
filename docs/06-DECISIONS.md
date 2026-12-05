# 06 â€” Decisions (ADR Log)

> Format: **ID Â· date Â· status Â· decision Â· context Â· consequences Â· source.**
> Status: `proposed` | `accepted` | `superseded`.
> If a decision changes, add a new ADR; do not rewrite history.

---

## ADR-001 â€” Build Handoff, not ShowUp (for now)

- **Date:** 2026-12-03
- **Status:** accepted
- **Decision:** The MVP is **Handoff** â€” escrow for crypto-native P2P resale (physical goods, meetup handoff).
- **Context:** ShowUp (booking deposits for salons) has a strong mechanic but the payer is a normal consumer without a stablecoin wallet. An on-ramp is a regulated, capital-intensive business we cannot ship in 15 days. Handoff's payer and payee already hold stablecoins.
- **Consequences:** Smaller beachhead, but no on-ramp dependency, higher transaction values, easier evidence, and a more visceral demo.
- **Revisit:** If a local on-ramp partner appears, ShowUp becomes a strong expansion.

---

## ADR-002 â€” Stack: Next.js + TypeScript + Tailwind

- **Date:** 2026-12-03
- **Status:** accepted
- **Decision:** Next.js App Router, TypeScript strict, Tailwind. Node 24 / npm 11.
- **Context:** Fast UI, API routes in one deployable, strong typing, no separate backend needed for the MVP.
- **Consequences:** One process to deploy. Domain logic must stay out of components (see `03`).

---

## ADR-003 â€” JSON file store for the MVP

- **Date:** 2026-12-03
- **Status:** accepted
- **Decision:** Persist to `data/db.json` behind a repository interface. No SQLite/Postgres in the MVP.
- **Context:** Native SQLite builds are a Windows risk; the hackathon needs zero-friction setup and a reliable demo.
- **Consequences:** Single-process only; atomic writes (temp + rename) and a write queue are required. Postgres migration is a later swap behind the same interface.

---

## ADR-004 â€” Mock Fiber node for local development

- **Date:** 2026-12-03
- **Status:** accepted
- **Decision:** Ship `scripts/mock-fiber.mjs` implementing the v0.10.1 JSON-RPC shapes; use it for UI and integration tests.
- **Context:** Real FNN setup (keys, faucet, channels, liquidity) blocks UI work and makes tests flaky.
- **Consequences:** Fast iteration; must validate preimages and state transitions. **The demo recording must show a real testnet payment.**

---

## ADR-005 â€” Platform-hosted escrow node (custodial MVP)

- **Date:** 2026-12-03
- **Status:** accepted (disclosed)
- **Decision:** The platform operates the escrow/merchant FNN node in the MVP. Seller proceeds are held/credited by the platform until payout.
- **Context:** Requiring each seller to run a node kills onboarding in 2 weeks.
- **Consequences:** Custodial risk and regulatory questions in production. Mitigations: testnet only, explicit disclosure, roadmap to per-seller nodes or scoped access (Clasp/FiberPass).

---

## ADR-006 â€” RUSD pricing; `Fibt` is the testnet currency

> **Superseded for the demo rail by ADR-015.** The product still supports RUSD
> (`DEMO_ASSET=RUSD` + `RUSD_TYPE_SCRIPT`), but every shipped deployment and every
> screenshot runs `DEMO_ASSET=CKB`, and the Stable++ faucet cannot fund an RUSD channel.
> Read the rest of this ADR as the original product thesis, not as the current config.

- **Date:** 2026-12-03
- **Status:** accepted
- **Decision:** Price items in RUSD. Invoices use `currency: "Fibt"` **plus** the exact RUSD `udt_type_script`.
- **Context:** `Currency` identifies the network, not the asset; RUSD is a UDT. Verified in `fiber-json-types/invoice.rs`.
- **Consequences:** The RUSD script must be copied from the v0.10.1 testnet config â€” never guessed. Fallback: CKB (`Fibt` without UDT) if RUSD is blocked.

---

## ADR-007 â€” Hold invoice with sha256 and a 24â€“48h final expiry

- **Date:** 2026-12-03
- **Status:** accepted
- **Decision:** Create hold invoices with `payment_hash` (no preimage), `hash_algorithm: "sha256"`, `expiry` â‰ˆ 900s, `final_expiry_delta` = 24â€“48h.
- **Context:** `final_expiry_delta` supports 16hâ€“14 days (v0.10.1 doc comment), so a meetup hold is feasible.
- **Consequences:** Preimage stays server-side. Cancel-after-`Received` is UNKNOWN â€” test on day 1; fallback settle+refund.

---

## ADR-008 â€” One active order per handoff; no disputes in MVP

- **Date:** 2026-12-03
- **Status:** accepted
- **Decision:** A handoff is `OPEN â†’ RESERVED â†’ SOLD` (or back to `OPEN`). Orders have `AWAITING_PAYMENT â†’ HELD â†’ RELEASED | CANCELLED | EXPIRED`.
- **Context:** Scope control; disputes/arbitration need evidence and policy.
- **Consequences:** In-person inspection is the proof. Add `DISPUTED` and an admin flow only if time remains.

---

## ADR-009 â€” Demo payer node; real wallet later

- **Date:** 2026-12-03
- **Status:** accepted
- **Decision:** The buyer checkout has a "Pay with demo wallet" button backed by a second FNN/mock node. Real Fiber wallet is roadmap.
- **Context:** A one-click walkthrough is needed for demos; normal buyers need a wallet.
- **Consequences:** Disclose the simulated wallet. Do not present it as a real user wallet.

---

## ADR-010 â€” Submit on 17 Dec

- **Date:** 2026-12-03
- **Status:** accepted
- **Decision:** Documentation and the demo are finished ahead of the delivery date.
- **Context:** No extensions; the last day is buffer, not build time.
- **Consequences:** Video and docs must be done by 16 Dec.

---

## ADR-011 â€” HELD means invoice Received + payment Inflight or Success

- **Date:** 2026-12-03
- **Status:** superseded by ADR-012 (real FNN has no sender session on the merchant node)
- **Decision:** The `HELD` transition requires `invoiceStatus = Received` and `paymentStatus âˆˆ {Inflight, Success}`.
- **Context:** The mock E2E exposed a wrong assumption: on a Fiber hold invoice the payer's payment stays `Inflight` while the receiver's invoice is `Received` (the decision window). `Success` only arrives after `settle_invoice`. Requiring `Success` would leave every hold stuck in `AWAITING_PAYMENT`.
- **Consequences:** The UI shows payment `Inflight` while funds are secured. `get_payment` is still polled so a failure/expiry is visible. The docs and tests were updated.
- **Source:** `docs/build/hold-invoice`; mock E2E in `docs/evidence/2026-12-03-mock-e2e.md`.

---

## ADR-012 â€” `HELD` is driven by the invoice, not the sender's payment status

- **Date:** 2026-12-04
- **Status:** accepted (supersedes ADR-011)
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

## ADR-013 â€” `DEMO_PAYER` is separate from `DEMO_MODE`

- **Date:** 2026-12-04
- **Status:** accepted
- **Decision:** `DEMO_MODE` selects mock vs real Fiber backend; `DEMO_PAYER` (default true)
  enables the in-app payer button independently.
- **Context:** `DEMO_MODE=false` used to disable paying, which made it impossible to demo a
  real testnet payment from the product UI.
- **Consequences:** `GET /api/fiber/status` exposes `demoMode`, `demoPayer` and `asset`.
  Set `DEMO_PAYER=false` for a public deployment where buyers pay from their own wallet.

---

## ADR-014 â€” Fiber channels must be public for durable routing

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

## ADR-015 â€” CKB (`Fibt`) is the demo rail; RUSD is deferred

- **Date:** 2026-12-04
- **Status:** accepted
- **Decision:** Build and demo on **CKB (`Fibt`)** testnet. Do not block on RUSD.
- **Context:** The Stable++ RUSD faucet fails every claim with RUSD-contract error 26, including
  a 1 RUSD self-transfer (see `evidence/2026-12-04-rusd-blocked.md`). Project guidance was to
  **use the CKB faucet for now** while the RUSD faucet is fixed. Plan kill-criterion: "No RUSD
  liquidity by 7 Dec â†’ use CKB (`Fibt`) for the demo and disclose."
- **Consequences:**
  - The hosted demo runs `DEMO_MODE=false, DEMO_ASSET=CKB` against real FNN.
  - The product thesis stays stablecoin escrow; the settlement asset on testnet is CKB.
  - `DEMO_ASSET=RUSD` remains supported and `npm run smoke:rusd` is ready, so switching back is a
    config change once the faucet works.
  - The imported design labels amounts RUSD. **Resolved 2026-12-05:** labels now follow
    `DEMO_ASSET` through one source of truth hydrated from `GET /api/health`
    (`evidence/2026-12-05-asset-guard.md`).

---

## ADR-016 â€” One asset per deployment, enforced at order time

- **Date:** 2026-12-05
- **Status:** accepted
- **Decision:** Handoff serves **one settlement asset per deployment** (`DEMO_ASSET`) and
  refuses (`409 CONFLICT`) to create an order for a listing stamped with a different asset.
- **Context:** A Fiber payment is single-asset end to end. The docs state that the invoice
  "contains the asset type" and that users "perform swaps when a channel path with sufficient
  liquidity exists". The data model already stored `asset` on handoffs and orders, but
  `createHandoff` stamped `DEMO_ASSET` while `createOrder` read `getAssetConfig()` and ignored
  the stored value â€” so a dataset created under one config and served under another could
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

## ADR-017 â€” Meter mode: invoice-free keysend instead of one-way channels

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
  - Docs corrected in `04-FIBER.md` and `evidence/2026-12-05-meter-mode.md`.

---

