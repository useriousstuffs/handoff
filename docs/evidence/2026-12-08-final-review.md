# 2026-12-08 — Final review: code and documentation

Scope: every file under `handoff/lib`, `handoff/app`, `handoff/design`, `handoff/scripts`,
`handoff/tests`, plus `README.md`, `docs/*.md` and `handoff/.env.example`. Method: read each
file against the docs that describe it (`docs/04-FIBER.md`, `docs/api.md`,
`docs/architecture.md`), and treat any value that could not be traced to a source or a test
as a defect. Nothing below is a style preference; each item changed behaviour, an error
message, or a claim a reader could check and find false.

## Code defects found and fixed

| File | Defect | Fix |
|---|---|---|
| `lib/db/repo.ts` | `handoff.created` event said `Handoff created for undefined CKB` on a rent-only listing (no sale price) | Message uses the sale price, or `rentPrice` per unit |
| `lib/db/store.ts` | `rail()` mapped **any** non-`CKB` value to `UDT`, so a legacy row with no `asset` was read as a token listing and then rejected as an asset mismatch | Only `UDT` / legacy `RUSD` map to UDT; everything else is CKB, the asset every pre-token row was created with. Test: `tests/db-store.test.ts` |
| `lib/fiber/types.ts` | `ChannelState.state_flags` typed as `string`, while `lib/fiber/rpc.ts` accepts `string \| string[]` (FNN 0.10.1 sends a string, the docs show an array) | Type widened to match the parser |
| `lib/fiber/index.ts` | Unused `AssetSymbol` import; decimal comment claimed the faucet was checked | Import removed; comment cites `docs/04-FIBER.md` §2 |
| `lib/domain/sessions.ts` | `targetPubkey` fell back to `""` when the node reported no pubkey, which would send a keysend payment nowhere | Throws `502` with a precise message instead of guessing |
| `lib/domain/sessions.ts` | `MAX_UNITS` (240) hardcoded again in `lib/http/validation.ts` | Schema imports the constant |
| `lib/domain/orders.ts` | Cancel event said "Funds released back to the buyer" even when nothing had been locked | Message depends on whether the order was `HELD` |
| `lib/domain/orders.ts` | `paymentStatus: "Success"` was a bare literal after settle | Documented as derived from a `Paid` invoice (`settle_invoice` cannot succeed otherwise) |
| `lib/domain/orders.ts` | Payout message said "must carry the {ticker} type script" but the check only proves a UDT attribute exists | Message states what is checked; comment records why a wrong UDT still cannot be paid |
| `lib/domain/demo-listings.ts` | Dead `meetupWindow()` duplicate of `lib/utils/time.meetupWindowUtc`; unused import | Both removed |
| `design/domain/escrow.ts` | **Fee hardcoded at 1%** while the server charges `FEE_BPS`; three UI strings also said "1%" | `calculateFeeBreakdown(price, bps)`, `setFeeBps`/`feePercentLabel`, hydrated from `/api/health` |
| `design/state/api.ts` | Receipt recomputed the fee locally instead of trusting `order.fee` from the server | Amount, fee and net derive from the stored order |
| `design/state/api.ts` | `ApiHandoff.asset` / `ApiOrder.asset` typed `"CKB" \| "RUSD"`; the server sends `"CKB" \| "UDT"` | Union corrected |
| `design/state/api.ts` | `PAYMENT_FAILED` mapped to `EXPIRED_WHILE_POLLING`, so a failed payment was shown as "Hold window expired" | Own scenario with accurate copy (`PAYMENT_FAILED`) |
| `design/domain/escrow.test.ts` | **Never executed** — vitest includes `tests/**` only — and asserted that `setAssetLabel("DOGE")` becomes `RUSD`, which the code stopped doing when the cWBTC rail landed | Ported to `tests/escrow-design.test.ts` (9 tests), expectations corrected |
| `scripts/e2e.ts`, `scripts/seed.ts` | Set the legacy `RUSD_TYPE_SCRIPT` / `DEMO_ASSET=RUSD` in new code | Use `UDT_TYPE_SCRIPT` / `UDT`; the alias remains supported for old env files |

## Why the fee fix matters

The server charges `FEE_BPS` (default 100). The UI computed `(units + 50n) / 100n`, i.e. 1%,
and printed "Seller fee (1%)". On a deployment with `FEE_BPS=200` the receipt would have
shown a fee and a net the server never charged. Verified with two instances:

```
hundredStat: "1%"    twoHundredStat: "2%"
orderAmount: "0.82"  orderFee: "0.0164"   (2% of 0.82)
receiptMentionsTwoPercent: true
feeIsTwoPercent: true    -> pass
```

`docs/api.md`, `README.md` and the UDT note now say "1% by default (`FEE_BPS`)" instead of
claiming a fixed 1%.

## Documentation corrected

| Document | Was | Now |
|---|---|---|
| `README.md` | "2.46 CKB in the latest run" — no run in the evidence has that figure, and the seed rent price is 20% of the sale price | `1.5 CKB: 3 × 0.5`, which is the `METER=PASS` run cited next to it |
| `README.md` | `DEMO_MODE` "`true` uses the demo rail, `false` uses real FNN" — false; only `FIBER_RPC_URL` selects the rail | Labels the deployment as a demo in health/status; `FIBER_RPC_URL` chooses the rail |
| `README.md` | 79 / 77 tests | 89 tests |
| `handoff/.env.example` | Same `DEMO_MODE` claim, in three places | Corrected; also says `DEMO_MODE` does not choose the rail |
| `docs/04-FIBER.md` | Two `UNKNOWN` bullets: cancel-after-`Received`, payer status after cancel | Both verified on real testnet (`Cancelled`, `Failed`), with the evidence link |
| `docs/04-FIBER.md` | Failure table still listed "Cancel fails after `Received` — UNKNOWN" | Row states it is supported and verified |
| `docs/04-FIBER.md` §8 | "Mock server contract — `scripts/mock-fiber.ts` implements…" | Demo rail contract: `lib/fiber/demo-rail.ts` is the logic, the script is the HTTP wrapper |
| `docs/07-OPEN-QUESTIONS.md` | Cancel rows said "real testnet pending" while another row recorded the verified result | Both marked verified with the evidence file |
| `docs/03-CODE-QUALITY.md` | Tooling block showed `next lint`, `prettier`, and `.mjs` scripts that do not exist in `package.json` | The real scripts (`eslint .`, `tsx scripts/*.ts`), with a note that no formatter is configured |
| `docs/02-PLAN.md` | `scripts/{mock-fiber.mjs,seed.mjs,e2e.mjs}` | `.ts` files |
| `docs/06-DECISIONS.md`, `docs/REFERENCE.md` | `scripts/mock-fiber.mjs` | `lib/fiber/demo-rail.ts` + `scripts/mock-fiber.ts` |
| `docs/getting-started.md` | "64 tests" | 89 tests |
| `docs/api.md` | Meter locks described as global | States the lock is per server instance; a shared KV store does not make it cross-instance |

## Verification (executed, not read)

```
npm run check       tsc clean · eslint 0 problems · 89 tests, 15 files
npm run build       succeeds
npm run verify      mock rail: release / cancel / expiry pass
```

Product flow against the production build with `FIBER_RPC_URL=demo`, `DEMO_ASSET=CKB`:

```
GET  /api/health                  ok · asset CKB · feeBps 100 · holdWindowHours 24
GET  /api/handoffs                4 seeded listings, mode BOTH
POST /orders                      amount 0.5 · fee 0.005 (1%)
POST /pay       -> HELD           invoice Received · payment Inflight
POST /release   -> RELEASED       invoice Paid · payment Success
POST /handoffs (mode RENT)        event: "Handoff created for 0.1 CKB/unit"   (was "undefined CKB")
POST /orders on that listing      409 (rent-only refuses escrow)
POST /sessions  maxUnits=4        0.1/unit · 2 ticks Success · spent 0.2 · COMPLETED
POST /sessions  maxUnits=241      400 (cap enforced from the shared constant)
```

Two deployments, `FEE_BPS=100` and `FEE_BPS=200`, checked in a real browser: the landing tile
and the receipt both follow the configured fee, and the order fee equals 2% of the amount.

## Limits of this review

- The real-FNN rail was not re-run end to end; the changes to orders/sessions were exercised
  against the demo rail and the mock E2E, and the fee/payout paths are covered by unit tests
  plus the browser check above.
- `send_payment`'s exact UDT-script comparison is still not possible from a parsed invoice
  (the attribute is untyped); the app now says so instead of claiming a script check.
- Cross-instance concurrency with a shared KV store remains last-write-wins. Documented in
  `docs/deployment.md` and `docs/api.md`; fixing it needs a transactional store.
