# Handoff — Engineering Reference

> **Status: DESIGN + FIBER API + REAL FNN TESTNET verified (CKB escrow hold/settle, and keysend meter mode).**
> **Demo rail: CKB (`Fibt`) — chosen while Stable++ fixes the RUSD faucet (error 26).**
> Last updated: 2026-12-05

---

## 1. What we are building

**Handoff** is escrow for crypto-native P2P resale. A seller creates a link for an item (GPU, phone, hardware wallet, sneakers, camera gear). The buyer locks the price in a Fiber **hold invoice** (CKB on the current testnet deployment; `DEMO_ASSET` also accepts RUSD). They meet and inspect. The buyer releases the funds, or cancels and the funds return. No custodian, no chargebacks, no ~3% Escrow.com fee.

One loop: **create link → lock funds → meet → inspect → release / cancel.**

---

## 2. The 10 rules

1. **Docs before code.** Every feature starts with a written acceptance criterion.
2. **No guessing.** If a value, field, or behavior is not verified, it goes in `07-OPEN-QUESTIONS.md` and stays out of code.
3. **One closed loop.** No marketplace, chat, shipping, disputes, or second audience in the MVP.
4. **Every claim has a source.** Link the doc or source file next to the claim.
5. **Money is integer base units.** Never floats. Format only at the UI edge.
6. **The preimage never leaves the server.** Not logged, not returned, not in a client bundle.
7. **All Fiber calls go through `lib/fiber`.** No ad-hoc `fetch` to the node.
8. **Green before merge.** `npm run typecheck`, `npm run lint`, `npm test` must pass.
9. **Disclose mocks.** The UI and docs say what is real vs simulated.
10. **Ship small, verifiable changes.** Small diffs are easier to review and to test.

---

## 3. Where to look

| File | Purpose |
|---|---|
| [`../README.md`](../README.md) | Review entry point: quick start, features, architecture, testing, deployment |
| `IMPLEMENTATION-PLAN.md` | Authoritative plan: protocol facts with citations, phases, gates, validation matrix |
| `README.md` | Documentation index (review docs vs working record) |
| `architecture.md` | Components, data flow, Fiber interaction, constraints |
| `getting-started.md` | Local setup (mock + testnet), environment, troubleshooting |
| `smart-contracts.md` | Network, contracts (none authored), addresses, wallets |
| `deployment.md` | Build/host requirements and production caveats |
| `01-PRODUCT.md` | Problem, audience, solution, business model, evidence |
| `02-PLAN.md` | Architecture, phases, timeline, acceptance criteria, risks |
| `03-CODE-QUALITY.md` | TypeScript, structure, errors, security, testing, git rules |
| `04-FIBER.md` | Verified v0.10.1 RPC schemas, hold-invoice lifecycle, liquidity |
| `05-RESOURCES.md` | Official docs, SDKs, faucets, prior art, links |
| `06-DECISIONS.md` | ADR log: what we decided and why |
| `07-OPEN-QUESTIONS.md` | Unknowns, defaults, who answers, resolution log |
| `08-RUNBOOK.md` | Local mock, real testnet, deployment, troubleshooting |
| `09-DEMO-WALKTHROUGH.md` | Demo walkthrough, pitch outline, recording checklist |
| `10-VALIDATION.md` | 48-hour interview sprint and pass/fail thresholds |

---

## 4. No-guesswork protocol

When something is unknown:

1. Check `04-FIBER.md` and the linked official page.
2. Check the Fiber **v0.10.1** source (`crates/fiber-json-types`, `crates/fiber-lib/src/rpc`).
3. Reproduce it with `lib/fiber/demo-rail.ts` / `scripts/mock-fiber.ts` or on testnet. Record the command and result.
4. If still unknown, write it in `07-OPEN-QUESTIONS.md` with a default assumption and ask in the Build on CKB Telegram or the Fiber DevRel team.
5. Record the resolution in `06-DECISIONS.md` with date, source, and consequence.

**Never hardcode an unverified value** — especially the RUSD type script, fee rates, expiry deltas, or channel minimums.

---

## 5. Current status (update this section)

- [x] Idea selected: Handoff (P2P resale escrow)
- [x] v0.10.1 RPC schemas verified from source
- [ ] Blocking open questions answered (see `07`)
- [ ] 48-hour validation sprint
- [x] Repo scaffold + mock Fiber
- [x] Hold-invoice engine (create/pay/status)
- [x] Release/cancel/expiry
- [x] Seller dashboard + buyer checkout
- [x] UX verification (headless Chromium, desktop + 390px)
- [x] **Responsive + interaction audit** — 80 page checks (8 widths) + 45 flow steps, 0 failures; a11y clean, see `evidence/2026-12-04-responsive-audit.md`
- [x] Imported light “waybill” design frontend (local demo store)
- [x] Imported “Tactile Die-Cut Studio Grey” redesign — new layout/palette/fonts, same four products + images and same wording; 48/48 flow steps, 40/40 layout checks, see `evidence/2026-12-04-studio-redesign.md`
- [x] Wire imported design store to the Fiber API (mock Fiber loop verified)
- [x] Real FNN v0.10.1 testnet E2E — CKB hold invoice Received → Paid/Success, cancel → Cancelled/Failed
- [x] **Real E2E through the product** — app API/UI create → pay → HELD → release → on-chain Paid/Success, public channel, see `evidence/2026-12-04-real-app-e2e.md`
- [x] **cWBTC UDT rail** — `DEMO_ASSET=UDT` + `UDT_TYPE_SCRIPT`; both nodes whitelist the token, a 20 cWBTC channel reached `ChannelReady`, and hold invoices settled **and** refunded on testnet, then again through the product API: `evidence/2026-12-07-cwbtc-udt-rail.md`
- [ ] Real RUSD (Stable++ token) channel/payment — still blocked by the Stable++ faucet (error 26); the UDT rail now covers the same capability with cWBTC
- [ ] Public relay routing (bottle/bracer Init did not complete locally; VPS/public address next)
- [x] **Final E2E** — real settle + real refund through the product, mock loop, 35 tests / 45 UI steps at that date (88 tests today), 40 layout checks: `evidence/2026-12-04-final-e2e.md`
- [x] **Fiber API audit** — every value and claim checked against FNN v0.10.1; chain→currency, expiry units, hold semantics, status enums, channel states, keysend fields: `evidence/2026-12-05-fiber-api-audit.md`
- [x] **One asset per deployment** — labels hydrate from `DEMO_ASSET`; `createOrder` rejects a mismatched listing before minting an invoice (ADR-016)
- [x] **Meter mode** — invoice-free `keysend` ticks, server-side cap, one running meter per listing, idle meters abandoned after 30 min: real testnet `METER=PASS`, `evidence/2026-12-05-meter-mode.md`
- [x] **HTTP API reference** — all 17 route files (20 handlers) documented from source: `api.md`
- [x] **Review fixes** — concurrent ticks can no longer double-pay, transient errors no longer kill a meter, a 25% spend guard protects the payer node, reload re-attaches to a running meter, and the E2E can no longer pass with zero payments: `evidence/2026-12-05-review-fixes.md`
- [x] **Truthful error states** — the UI no longer blames the Fiber node for a listing conflict or an unreachable app, and every error state has a working retry; proven by killing the escrow node and recovering: `evidence/2026-12-05-error-copy.md`
- [x] **Seller payout** — seller invoice validated with `parse_invoice` (currency, asset, exact net), stored on the listing, paid at release; wrong amounts rejected before any money moves: real testnet `PAYOUT=PASS`, `evidence/2026-12-05-seller-payout.md`
- [x] **Checklist review** — dead code removed, lint noise eliminated (0 problems), stale hook deps and README test counts corrected; local demo, mock E2E, production build and a headless browser run of both flows re-verified: `evidence/2026-12-05-checklist-review.md`
- [x] **Vercel-ready demo rail** — `FIBER_RPC_URL=demo` runs the mock in process (no node, no second port), `/tmp` storage default, auto-seeded showcase listings with bundled photos; verified escrow + meter + browser flow with no mock server running: `evidence/2026-12-05-vercel-demo-rail.md`
- [x] **Wallet identity (W0)** — CCC connector (JoyID, OKX, UniSat…), buyer address validated, stored on the order and shown on the receipt; payments still come from the platform payer: `evidence/2026-12-07-wallet-identity.md`
- [x] Documentation and demo walkthrough written (`09-DEMO-WALKTHROUGH.md`, refreshed screenshots)
- [x] **Final review** — file-by-file audit against the docs: fee display now follows `FEE_BPS`, a legacy row can no longer be read as a UDT listing, a failed payment is no longer shown as an expired hold, the unused `design/` test was ported into the suite (89 tests), and every stale doc claim was corrected: `evidence/2026-12-08-final-review.md`
- [x] Demo walkthrough **recorded** — [3-minute narrated video](https://drive.google.com/file/d/1B7UVmxnYJnpzMRc9l0bV6gDgKVqWfvh1/view?usp=sharing) (hosted, not committed; scenes in `demo/README.md`)

---

## 6. Definition of done (MVP)

- A seller can create a handoff link with a price in the deployment asset and a meetup window.
- A buyer can open the link, create an order, and pay a **real testnet hold invoice**.
- The order reaches `HELD` when `get_invoice = Received` (or `Paid`). The sender's payment status is
  display-only (ADR-012).
- The buyer can release; the invoice settles in the channel and the seller is credited. A payout to
  the seller's own wallet is a separate phase (see `IMPLEMENTATION-PLAN.md` §5).
- The buyer can cancel before release; the invoice cancels; funds return.
- An expired unpaid invoice moves the order to `EXPIRED` and reopens the handoff.
- The UI shows the real state and an "under the hood" Fiber panel.
- The demo runs 10/10 times; the video is recorded; mocks are disclosed.
- The repository, documentation and demo walkthrough are ready.

---

## 7. Change log

| Date | Change | By |
|---|---|---|
| 2026-12-03 | Created reference set; verified RPC schemas | Cline |
