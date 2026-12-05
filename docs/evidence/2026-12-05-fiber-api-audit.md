# Evidence — 2026-12-05 — Implementation audit against the FNN 0.10.1 source

Every value the app sends to Fiber or displays about Fiber was checked against
`crates/` in FNN v0.10.1 and the Fiber docs. This is the result, including three things
that were wrong and are now fixed.

## Verified correct (no change needed)

| Claim in code | Source | Verdict |
|---|---|---|
| Chain → invoice currency (`Fibb`/`Fibt`/`Fibd`) | `fiber-lib/src/ckb/contracts.rs:178-182` for both genesis hashes; `fiber-json-types/src/invoice.rs:12-20` for the enum | correct |
| `expiry` is **seconds** | `invoice.rs`: "The expiry time of the invoice, in seconds" | correct (`900`) |
| `final_expiry_delta` is **milliseconds**, 24h used | validated against `MIN_TLC_EXPIRY_DELTA` and `MAX_PAYMENT_TLC_EXPIRY_LIMIT` (`rpc/invoice.rs:242-252`) | 24h is inside the accepted range |
| `payment_hash` without `payment_preimage` = hold invoice | `invoice.rs`: "This condition indicates a 'hold invoice' for which the tlc must be accepted and held" | correct |
| Invoice statuses | `fiber-types/src/invoice.rs:256`: `Open, Cancelled, Expired, Received, Paid` | exact match |
| Payment statuses | `fiber-types/src/payment.rs:20`: `Created, Inflight, Success, Failed` | exact match |
| Channel states used (`ChannelReady`, `NegotiatingFunding`, `Closed`) | `fiber-json-types/src/channel.rs:383-410` | exact match |
| `keysend` + `target_pubkey` + `amount`, random hash | `payment.rs:178,225` | correct |
| 8 decimals for CKB (shannons) and RUSD | CKB docs + Stable++ faucet cell decoded | correct |
| Invoice address prefix `fibt1…` on testnet | docs: "starting with fibt1... on testnet" | correct |
| Explicit `max_fee_amount` instead of FNN's `max_fee_rate` default | `payment.rs:209`: default 5 per thousand (0.5%), no absolute cap | intentional, documented |

## Fixed: the meter used the wrong fee basis and a magic constant

`sessions.ts` charged `max_fee_amount = amount × FEE_BPS + 1_000_000 shannons`. Two
faults: it used the **seller** fee (1%) as a routing cap, and the `1_000_000` floor was
invented. It now uses `PAYER_MAX_FEE_BPS` with the same floor-of-1 rule as the escrow
path, so both rails have one documented fee policy.

## Fixed: `state_flags` is a string, never an array

`ChannelState` is `#[serde(tag = "state_name", content = "state_flags")]`
(`channel.rs:382`). Flags are a pipe-joined string; `ChannelReady` and `Stale` have no
flags at all. The first fix in this session allowed "array or string", which was still
wrong: the array branch is dead and the code comment said the opposite of the truth. Now
`z.string().optional()`, with a test that covers the real shapes.

> Note: the Fiber docs table shows `state.state_flags (e.g. ["PublicChannel"])`. That
> example does not match the 0.10.1 serialization in this build.

## Fixed: UI copy hardcoded config

The receipt, footer, seller desk and landing page all hardcoded "1% seller fee" and
"24h hold" while `FEE_BPS` is configurable. `/api/health` now also returns `feeBps` and
`holdWindowHours`, the store hydrates them, and every claim is rendered from that value.
With the default `FEE_BPS=100` nothing changes visually; with `FEE_BPS=50` the UI says
0.5% instead of lying.

## Invoice window bounds: a docs/source discrepancy worth knowing

`NewInvoiceParams.final_expiry_delta` carries the doc comment "Minimal value is 16 hours,
and maximal value is 14 days", but the code that accepts or rejects the request compares
against `MIN_TLC_EXPIRY_DELTA` = `1 commitment epoch × 4h × 2/3` = **9,600,000 ms**
(2h40m), and `MAX_PAYMENT_TLC_EXPIRY_LIMIT` = 14 days. 24h satisfies both readings. The
comment in `lib/domain/orders.ts` now states this instead of quoting one number.

## Checked and left alone

- `design/domain/escrow.ts` still prints "24h hold" in state copy. `HOLD_WINDOW_MS` is a
  fixed server constant (not env-configurable), so the copy is true; wiring it through
  every state string would touch the test suite for no behavioural gain.
- `formatUnits` truncates rather than rounds, and always has. Amounts that matter are
  formatted at full asset precision (`formatUnits(amount, 8, 8)`); channel balances use
  two decimals for display only.
- `scripts/mock-fiber.ts` uses `fibtmock1…` addresses and a deliberately invalid RUSD
  script, satisfying the "clearly fake placeholder" rule.

## Addendum — 2026-12-05, second sweep

Three more issues found by exercising the new meter endpoints, all fixed:

1. **No guard against two meters on one listing.** `POST /api/sessions` could be called
   twice (double click, or two tabs), billing the same buyer twice. The check now lives
   inside the JSON store's write lock (`createSessionRecord`), so concurrent starts
   cannot both pass it. Verified live: second start returns `409 CONFLICT`.
2. **A crashed client locked a listing forever.** Two aborted E2E runs left sessions in
   `RUNNING`, and every later start returned 409. A meter with no tick for 30 minutes is
   now closed as abandoned when the next start evaluates it, and
   `GET /api/sessions?handoffId=…` lets a reloaded client find and stop the meter it lost.
3. **Our own mock disagreed with FNN.** `scripts/mock-fiber.ts` returned
   `state_flags: ["PublicChannel"]` (an array) while real FNN returns a pipe-joined
   string, so `/api/fiber/status` returned 502 against the mock once the schema was
   corrected. The mock now matches `channel.rs:382`.

Also refreshed every screenshot in `docs/screenshots` from the current build: the old
set showed `RUSD` amounts while the README states the rail is CKB. The demo database was
re-seeded so the landing page shows the four showcase listings with their studio photos.

