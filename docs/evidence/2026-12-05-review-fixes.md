# Evidence — 2026-12-05 — Review fixes: meter safety and recovery

Found while evaluating the project against the hackathon criteria; every item was
reproduced against the running app on real FNN testnet before and after the fix.

## 1. Concurrent ticks could pay twice past the cap (fixed)

`tickSession` read the session, sent a payment, then wrote the tick back. Two concurrent
ticks both passed the cap check, both paid, and the second write overwrote the first's
record — money moved, records did not. The UI's 4 s interval could trigger this by itself
when a tick took longer than the interval.

Fix: an in-process per-session in-flight set. A second tick while one is running returns
`409 CONFLICT` ("A meter tick is already in flight"). Proof — five simultaneous ticks
against a 2-unit cap:

```
tick statuses: [200,409,409,409,409]
units after burst: 1 of 2  spent: 0.82
CONCURRENCY=PASS
```

## 2. A transient error permanently killed a rental (fixed)

Any thrown error marked the session `FAILED` and stopped it. Now:

- a `Failed` payment is recorded but does **not** consume an authorised unit;
- an `Inflight` tick keeps the session `RUNNING` and is counted against the cap;
- reads (`GET /sessions`, `GET /sessions/:id`, `stop`) reconcile in-flight ticks against
  `get_payment`, moving them to `Success` (counting the amount) or `Failed`;
- if `send_payment` throws, the server compares the channel's outbound balance before and
  after: a drop of at least the tick amount records a pending tick so the cap reflects the
  money, otherwise the session stays retryable.

A related factual finding: FNN **rejects** `keysend` with a caller-supplied
`payment_hash` — `InvalidParameter: "keysend payment should not have payment_hash"` — so
the node must choose the hash. That is why the balance check exists.

## 3. A session could drain the platform payer node (fixed)

The payer is a platform-hosted wallet; nothing limited how much one session could
authorise. Added a spend guard: `cap * 100 <= local * 25`
(`MAX_SESSION_SHARE_PERCENT = 25`). Proof:

```
oversized session: 409 INSUFFICIENT_LIQUIDITY
```

## 4. Reloading the page lost the running meter (fixed)

The API had `GET /api/sessions?handoffId=` but the UI never used it, so a reload showed the
start form while a meter was still running server-side — and starting again returned 409
with no way forward. The panel now re-attaches to a `RUNNING` session, offers **Resume
ticks** / **Stop meter**, and after a stop offers **Start another meter**. A finished
session no longer hides the start form on a fresh visit. Proof:

```
{ showsRunning: true, showsResume: true, showsStartForm: false,
  showsAnother: true, freshForm: true }
RELOAD=PASS
```

## 5. The meter E2E could pass with zero payments (fixed)

`session-e2e.mjs` compared `unitsUsed` to the number of successful tick responses, so a run
where every tick failed reported `ok: true` (0 === 0). It now requires exactly three
successful ticks and a positive balance delta. Re-run after all fixes:

```
tick hashes: 0x7b19b0d7f9, 0x1dbd9da882, 0x5b3369321c
perUnit 0.82 · units 3 · spent 2.46 · remoteDelta 246,000,000 shannons
METER=PASS
```

## Verification

```
npx tsc --noEmit   clean
npx vitest run     13 files, 67 tests passed  (adds tests/meter-guard.test.ts)
npx eslint .       0 errors
npm run build      succeeds
npm run e2e:meter  METER=PASS (real testnet, stricter assertions)
```

Screenshots: [`meter-reload.png`](../screenshots/meter-reload.png) (panel re-attached after a
reload), [`meter-stopped-ui.png`](../screenshots/meter-stopped-ui.png) (Stop → Start another
meter).
