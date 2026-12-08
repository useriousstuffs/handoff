# Evidence — 2026-12-05 — "The payment rail is unavailable" (fixed)

Reported from the UI:

> The payment rail is unavailable right now. Your funds have not moved. The Fiber escrow
> node did not respond to the status check.

## What actually happened

Two things, one real and one a bug:

1. **The escrow FNN node was genuinely down.** I had been restarting it during rebuilds, and
   a click landed while it was stopped. In that exact situation the copy is correct.
2. **The UI blamed Fiber for the wrong causes and could not recover.**

`errorScenarioFor` mapped *everything* that was not liquidity/expiry/payment-failed onto
`RAIL_OFFLINE`:

```ts
// before
if (code === "INSUFFICIENT_LIQUIDITY") return "INSUFFICIENT_LIQUIDITY";
if (code === "INVOICE_EXPIRED") return "EXPIRED_WHILE_POLLING";
if (code === "PAYMENT_FAILED") return "EXPIRED_WHILE_POLLING";
return "RAIL_OFFLINE";
```

So a `409` ("This handoff is already reserved"), a browser `NETWORK` failure (the app itself
unreachable), or a validation error all produced "The Fiber escrow node did not respond" —
a false statement about the node.

The retry also dead-ended: after a failed lock, the store kept a **placeholder order** built
locally, and `refreshStatus` tried to `sync` it. That order never existed on the node, so
Retry returned 404 → `RAIL_OFFLINE` again, forever.

## Fix

Three distinct outcomes, each with honest copy and the server's own message where it is
specific:

| Cause | Scenario | Headline |
|---|---|---|
| `NETWORK` / `BAD_RESPONSE` (app unreachable) | `SERVICE_OFFLINE` | "The Handoff service did not answer." |
| `409` / `404` / `400` about this listing | `LISTING_UNAVAILABLE` | "That action is not available for this listing." + the server message |
| `FIBER_UNAVAILABLE` / `FIBER_RPC_ERROR` | `RAIL_OFFLINE` | "The payment rail is unavailable right now." |

`refreshStatus` now re-reads the listing from the server when the local order is a failed
placeholder, instead of syncing an id that never existed. "Refresh listing" / "Try again" /
"Retry connection" all route through it, so every error state has a working exit.

## Proof

Unit mapping (`tests/error-scenario.test.ts`, 4 tests):

```
NETWORK/BAD_RESPONSE -> SERVICE_OFFLINE
CONFLICT/NOT_FOUND/VALIDATION_ERROR -> LISTING_UNAVAILABLE
FIBER_UNAVAILABLE/FIBER_RPC_ERROR -> RAIL_OFFLINE
INSUFFICIENT_LIQUIDITY, INVOICE_EXPIRED, PAYMENT_FAILED unchanged
designErrorMessage passes the server text through
```

Real node outage, driven from the browser (`RAIL_COPY=PASS`):

```
escrow pid: 27816          (killed, then restarted by the probe)
{ "railHeadline": true, "railNoFundsMoved": true,
  "railSaysNodeSilent": true, "recovered": true }
RAIL_COPY=PASS
```

After the node returned, **Retry connection** restored `Lock 5 CKB` from the same page.
Channels survived the restart (`0x4f32ebb8… ChannelReady`), so recovery is real, not a
reload illusion.

Listing conflict, rendered DOM (inspection):

```
That action is not available for this listing.
This handoff is already reserved
[Refresh listing]
Listing: Not available
```

Screenshots: [`error-rail-offline.png`](../screenshots/error-rail-offline.png) and
[`error-listing-conflict.png`](../screenshots/error-listing-conflict.png). The third state
(app unreachable) has no distinct capture: the image once saved as `error-service-offline.png`
was byte-identical to the conflict one, so it was deleted rather than left as false evidence.
That state is covered by the unit tests, not by a screenshot.

## Note

`LOCKED ≠ SENT` and `·` looked corrupted in my terminal logs; that was PowerShell decoding
child stdout, not the browser. `tools/check-encoding.mjs` reports 0 mojibake lines and the
screenshots render correctly.

## Validation

`npm run check` green (77 tests), `npm run build` succeeds, 141 doc links 0 broken,
`tools/check-encoding.mjs` 122 files / 0 lines.
