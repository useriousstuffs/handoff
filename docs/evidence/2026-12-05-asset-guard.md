# Evidence — 2026-12-05 — One asset per deployment (guard) and CKB ticker

## 1. The amount ticker now follows `DEMO_ASSET`

The design layer used to hardcode `RUSD` next to every amount. It now reads one
source of truth, hydrated from deployment config:

| Layer | Before | After |
|---|---|---|
| `design/domain/escrow.ts` | `RUSD` literals in every message | `getAssetLabel()` / `setAssetLabel()` |
| `HandoffStore` | no asset awareness | `assetLabel` in context, hydrated from `/api/health` |
| `HandoffCard`, `EscrowReceiptCard`, `ProofDrawer`, `SellerDeskPage`, `LandingPage`, `StateMatrixPage` | `RUSD` literals | `assetLabel` |

`GET /api/health` now returns `demoPayer` alongside `demoMode` and `asset` in both the
`ok` and `degraded` branches, because asset and demo flags are deployment config and
must survive a Fiber node outage. `degraded` still reports `asset`.

Browser check against the production build (`npm run start`, `DEMO_ASSET=CKB`):

```
/                                    RUSD=0  CKB=20  overflowX=false
/sell                                RUSD=0  CKB=24  overflowX=false
/h/ho_52e0aea6e0f44b1a94215942       RUSD=0  CKB=6   overflowX=false
/h/ho_ed2352e035674096995f9fee       RUSD=0  CKB=6   overflowX=false
/matrix                              RUSD=0  CKB=4   overflowX=false
390px /                              RUSD=0  CKB=20  overflowX=false
390px /sell                          RUSD=0  CKB=24  overflowX=false
```

Screenshots: `.ux-evidence/handoff-imported-20261203-200423/asset-*.png`.

One claim was **not** asset-neutral, and was wrong for CKB: the landing "Stable unit /
RUSD = stable pricing" card. It now renders asset-specific copy. For CKB it reads
"CKB = same unit as the network" and explains that the escrow needs no bridge or swap.
CKB is volatile, so the stablecoin claim would have been false.

## 2. One asset per deployment, enforced

Fiber payments are single-asset end to end. The docs state that the invoice "contains
the asset type" and that users "perform swaps when a channel path with sufficient
liquidity exists". A listing therefore cannot be settled in an asset the deployment
has no channels for.

`lib/domain/orders.ts` now exports `assertAssetMatchesConfig(handoffAsset, configAsset)`
and calls it inside `createOrder` **before** the node is touched, so a mismatched
listing never mints an invoice. `createHandoff` stamps `DEMO_ASSET`, so a client can
never choose the asset.

Live proof against the production build (`DEMO_ASSET=CKB`, real FNN escrow on 8227):

```
mismatched (RUSD listing on a CKB deployment)
  status: 409
  body: {"ok":false,"error":{"code":"CONFLICT","message":"This listing is priced in RUSD, but this deployment settles CKB.","details":{"handoffAsset":"RUSD","configAsset":"CKB"}}}
matching (CKB listing on a CKB deployment)
  status: 200
  order: ord_83a663a4d1364cd0bfc28420 CKB
  cancel status: 200 CANCELLED
listing status after cleanup: OPEN asset: CKB
GUARD=PASS
```

## 3. Two error-reporting bugs found while testing

A UTF-8 BOM in `data/db.json` (PowerShell `Set-Content -Encoding UTF8` writes one)
crashed every write, and the API reported **"Request body must be valid JSON"** with
HTTP 400. Two separate faults:

1. `toAppError` mapped *any* `SyntaxError` to a client validation error. Every route
   parses bodies through `parseJsonBody`, which raises its own precise error, so a
   bare `SyntaxError` is never a body problem. It is now logged as `app.syntax_error`
   and returned as `INTERNAL_ERROR` (500).
2. `JsonStore.read` rethrew the raw `SyntaxError` for a corrupt data file. It now says
   `Data file is not valid JSON (<path>). Fix or remove it before retrying.`

Tests: `tests/db-store.test.ts` (missing file returns an empty database; a BOM-corrupted
file raises the explicit message) and an added case in `tests/errors.test.ts`.

## Verification

```
npx tsc --noEmit                  clean
npx vitest run                    10 files, 60 tests passed
npx eslint .                      0 errors (no-console warnings in scripts only)
npm run build                     succeeds
```
