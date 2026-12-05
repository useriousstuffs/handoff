# Evidence — 2026-12-05 — Checklist review

A repo-wide pass against the submission checklist (understand every change, keep scope focused,
keep the code simple, simple UI, runnable demo, useful README, test what matters). This file
records what was inspected, what changed, and what was actually executed.

## Changes

| Area | Change | Why |
|---|---|---|
| Dead code | Deleted `handoff/lib/api-types.ts`, `reserveHandoff()` (`lib/db/repo.ts`), `canRelease()` / `canCancel()` (`lib/domain/state-machine.ts`), `randomHash()` (`lib/fiber/amounts.ts`), `formatDateTime()` + its `Intl` formatter (`lib/utils/time.ts`) | Zero references anywhere in the repo; the state machine already guards release/cancel |
| Lint noise | `eslint.config.mjs` allows `no-console` in `scripts/**` | CLI scripts print progress and JSON summaries; 60 of 61 warnings were that rule |
| Stale hook deps | Removed `loadHandoffs` from seven `useCallback` dependency arrays that never call it (`design/state/HandoffStore.tsx`) | `react-hooks/exhaustive-deps` flagged them; the function is `useCallback(..., [])`, so behaviour is unchanged |
| README | Test counts corrected: `38 unit tests` → `77`, `64 Vitest tests` → `77` | Both were stale |
| REFERENCE | "buyer locks RUSD" → asset-neutral wording; final-E2E line marked as of that date; acceptance criterion no longer names RUSD | The live deployment settles CKB |

No functionality was added or removed. All edits are deletions of unused code, lint
configuration, dependency-array hygiene, and documentation corrections.

## Validation (executed, not assumed)

```text
npm run check          tsc --noEmit clean · eslint 0 problems · vitest 77/77 passed (14 files)
npm run build          production build succeeded
npm run verify         mock rail: release path, cancel path, expiry path all pass
node tools/check-links.mjs       (run after the documentation edits)
node tools/check-encoding.mjs    (run after the documentation edits)
```

Local demo rail (`DEMO_MODE=true`, mock Fiber on 18227/18228, fresh `DATA_DIR`), driven through
the product HTTP API on a production build:

```text
POST /api/handoffs/:id/orders   -> AWAITING_PAYMENT
POST /api/orders/:id/pay        -> HELD
POST /api/orders/:id/release    -> RELEASED

POST /api/sessions              -> RUNNING, units 0/3
POST /api/sessions/:id/tick x2  -> Success, 0.25 each, spent 0.5
POST /api/sessions/:id/stop     -> COMPLETED, units 2, spent 0.5
```

Browser (headless Chromium, production build, 1440 px), after the `HandoffStore` edit:

```text
/h/<listing>   Lock -> Pay with demo wallet -> "Funds secured" -> Release -> confirm
               -> "Settlement complete"       0 console errors
/h/<listing>   Start meter -> 2 automatic ticks (2/4) -> Stop meter -> completed
               0 console errors
/              #section-two-modes present, "Meter with invoice-free payments" visible,
               /rent link present, 0 console errors
```

Real testnet app (FNN 0.10.1, escrow 8227 / payer 8237) was left running and answered:

```json
{ "status": "ok", "demoMode": false, "asset": "CKB",
  "fiber": { "version": "0.10.1", "channels": 3 x ChannelReady } }
```

## Remaining gaps (not fixed, deliberately)

- Browser wallet (JoyID/CCC) is still not implemented. The current payer is a platform-hosted
  testnet node and the UI labels it as such.
- RUSD cannot be funded while the Stable++ faucet rejects transfers with contract error 26.
- Public relay routing needs a node with a public announced address; the local pair works.
- No CI and no committed browser-test runner; the Playwright harness lives outside the repo
  because it embeds machine paths.
- Demo video is not recorded.
