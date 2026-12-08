# 07 — Open Questions

> **Rule:** no code depends on a **blocking** question. If unanswered, use the default, mark the assumption in code with `// ASSUMPTION: Q# — see docs/07-OPEN-QUESTIONS.md`, and keep moving.

---

## Blocking (before real testnet)

| # | Question | Default if unanswered | Who can answer |
|---|---|---|---|
| Q1 | Exact **RUSD type script** JSON (code_hash, hash_type, args) for v0.10.1 testnet? | Use CKB (`Fibt`, no UDT) for the demo; mock uses a clearly fake placeholder | User, from `config/testnet/config.yml`; Fiber DevRel |
| Q2 | Is an FNN node already running? What OS/host? | Develop against the mock; set up a Linux VPS later | User |
| Q3 | Seller payout: a Fiber invoice, or an internal balance in the MVP? | Optional payout invoice; internal balance fallback | User |
| Q4 | Is a **platform-hosted escrow node** (custodial MVP) acceptable? | Yes, testnet only, disclosed in UI/docs | User |
| Q5 | Buyer payment: demo payer node, real wallet, or both? | Demo payer primary; real wallet roadmap | User |

---

## Non-blocking (proceed with default)

| # | Question | Default |
|---|---|---|
| Q6 | Target city/community for the pilot? | Online crypto Telegram/Discord + one local meetup |
| Q7 | Team members and roles? | Solo + AI; recruit a designer/GTM if possible |
| Q8 | Product name? | **Handoff** |
| Q9 | Disputes/arbitration in scope? | No; release/cancel only |
| Q10 | Deployment target? | Local + tunnel for demo; VPS recommended |
| Q11 | Demo item and amount? | "GPU" story; **5 RUSD** on testnet |
| Q12 | Delivery date? | Documentation and demo completed before the deadline |

---

## Questions for organizers / DevRel

Ask in the Build on CKB Telegram or to the Fiber DevRel team:

1. What are the exact publishing fields, and can the video or hosted URL be updated after publishing?
2. Is a **testnet-only** implementation acceptable for every flow? (The brief says the video may show Fiber functionality not available in the hosted interface.)
3. "Fiber LSP infrastructure will be available" — is there any shared service, or is it strictly self-run for this project?
4. Is `cancel_invoice` after `Received` supported in v0.10.1? (RPC comment says `Open` only; tutorial cancels after `Received`.)

---

## Known discrepancies / tests to run

| Item | Observation | Test | Status |
|---|---|---|---|
| `cancel_invoice` after `Received` | RPC doc comment says only `Open`; official tutorial cancels after `Received` | Create hold → pay → `Received` → cancel; record result | **Verified (`Cancelled`) on mock and real testnet** — `evidence/2026-12-04-real-testnet.md` |
| Payer status after cancel | Does the payer move to `Failed`, or stay `Inflight`? | Same test, poll `get_payment` | **Verified (`Failed`) on mock and real testnet** |
| `final_expiry_delta` behavior | Doc says 16h–14 days; confirm the invoice actually holds that long | Create with 24h; wait/observe; do not wait 24h if not needed — inspect HTLC expiry | **Source verified; runtime pending** |
| RUSD faucet amount | How much RUSD per claim? | Claim once; record | **UNKNOWN** |

---

## Resolution log

| Date | Question | Answer | Source | Decision |
|---|---|---|---|---|
| 2026-12-03 | RPC schemas | Verified `NewInvoiceParams`, `PaymentStatus`, `CkbInvoiceStatus` | v0.10.1 `fiber-json-types` | `04-FIBER.md` |
| 2026-12-03 | Hold window | `final_expiry_delta` 16h–14 days | `invoice.rs` doc comment | Use 24–48h |
| 2026-12-03 | Product direction | Handoff over ShowUp | Payer/wallet constraint | ADR-001 |
| 2026-12-03 | HELD condition | Invoice `Received` + payment `Inflight` or `Success` | Mock E2E + hold-invoice tutorial | ADR-011 → superseded by ADR-012 |
| 2026-12-03 | Cancel after `Received` | Real testnet: invoice `Cancelled`, payer payment `Failed` | `evidence/2026-12-04-real-testnet.md` | Supported |
| 2026-12-03 | Release/cancel/expiry | All three paths pass | `npm run verify` + real E2E | Keep |
| 2026-12-04 | RUSD faucet | Every claim fails with RUSD-contract error 26, even a 1 RUSD self-transfer | `evidence/2026-12-04-rusd-blocked.md` | Not usable |
| 2026-12-04 | **Which asset for the demo?** | **Guidance: use the CKB faucet for now while RUSD is fixed** | Project guidance | **ADR-015 — demo on CKB** |
| 2026-12-04 | Asset-aware UI labels | Should the ticker follow `DEMO_ASSET`? | Implemented | **Resolved — option 2, see below** |
| 2026-12-05 | Buyer chooses the asset | "Lock whatever asset the buyer holds" | Fiber pays one asset end to end; swaps need liquid paths | **ADR-016 — one asset per deployment** |

## Resolved — asset-aware labels

The imported design hardcoded **RUSD** in copy while the demo settles in **CKB**. Option 2 was
implemented: the label comes from one source of truth (`getAssetLabel()` in
`design/domain/escrow.ts`), hydrated from `GET /api/health` (`asset`, with `DEMO_ASSET` set by
the deployment). The receipt now reads `0.5 CKB` on the CKB rail and `5 RUSD` on the RUSD rail.

The one claim that could not be made asset-neutral was the landing "RUSD = stable pricing" card:
CKB is volatile, so it now renders asset-specific copy. Verified on the production build: zero
`RUSD` occurrences on `/`, `/sell`, both handoff pages and `/matrix`, at 1440px and 390px, with
no horizontal overflow (`evidence/2026-12-05-asset-guard.md`).

---

## Closed — buyer-selected asset

Raised as a product idea: let the buyer lock whichever asset they already hold instead of a
fixed one. Correct as an outcome, but it is a liquidity feature, not a dropdown. A Fiber
payment is single-asset end to end, so "pay with what you hold" requires the *seller* to have
channels in that asset, or a swap counterparty on a path with sufficient liquidity. Without
that, an asset picker advertises options the deployment cannot settle. Decision and enforcement
are recorded in ADR-016.

---

## Assumptions currently in code

_None yet — docs phase._
