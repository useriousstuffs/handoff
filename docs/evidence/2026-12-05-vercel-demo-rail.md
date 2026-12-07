# Evidence — 2026-12-05 — Vercel-ready demo rail

Goal: make the repository deployable to Vercel with no Fiber node, no second process and no
external service, while keeping the real-Fiber path unchanged.

## What changed

| Piece | Change |
|---|---|
| `handoff/lib/fiber/demo-rail.ts` | New. The mock state machine extracted from `scripts/mock-fiber.ts` as a transport-free module (`createDemoState`, `handleDemoRpc`, `handleDemoCall`). |
| `handoff/scripts/mock-fiber.ts` | Now a thin HTTP wrapper over that module, so the script and the serverless path cannot drift. `startMockFiber()` and the CLI entry are unchanged. |
| `handoff/lib/fiber/rpc.ts` | `FiberRpcClient` takes a role and dispatches to the in-process rail when the URL is exactly `demo`. |
| `handoff/lib/env.ts` | `FIBER_RPC_URL` / `PAYER_RPC_URL` accept `demo` and default to it when `VERCEL` is set; `DATA_DIR` defaults to `/tmp/handoff` there; new `DEMO_AUTOSEED` (default true on Vercel). |
| `handoff/lib/domain/demo-listings.ts` | New. Seeds four showcase listings with **stable ids** (`ho_demo_iphone`, …), meetup windows relative to today, and photos that ship in `public/`. Re-seeds when no `OPEN` listing remains, using a `-2`, `-3` suffix per restock so a consumed listing is never recreated under the same id. |
| `handoff/lib/domain/uploads.ts`, `handoff/lib/http/validation.ts` | Listing photos may be an uploaded file (`/api/uploads/<name>.<ext>`) or a bundled image (`/src/assets/images/<name>.<ext>`); both patterns reject traversal and other extensions. |
| `handoff/lib/db/store.ts` | `JsonStore` can persist the whole document over a KV/Redis REST API (`KV_REST_API_URL` / `KV_REST_API_TOKEN`, or the Upstash equivalents) instead of `DATA_DIR`; without those variables nothing changes. |
| `handoff/lib/domain/status.ts` | `/api/fiber/status` reports `demoMode: true` whenever the rail is `demo`, even if `DEMO_MODE=false`; a simulation is never presented as a live node. |
| `handoff/app/api/handoffs/route.ts`, `.../[id]/route.ts` | Call `ensureDemoListings()` before reading, so a cold instance is never an empty catalogue. |
| `handoff/.env.example`, `README.md`, `docs/deployment.md`, `docs/architecture.md` | Document the Vercel shape and its caveats. |

## Verification

No mock server was running (`:18227` free) for any of the `demo` runs below.

```text
build                    next build succeeded
check                    tsc clean · eslint 0 problems · vitest 77/77
verify                   mock HTTP rail: release / cancel / expiry still pass after the refactor
```

`FIBER_RPC_URL=demo PAYER_RPC_URL=demo DEMO_AUTOSEED=true DATA_DIR=./data/vercel-check`,
production build on :3002:

```text
GET /api/health          status=ok demoMode=True asset=CKB fnn=0.10.1 channels=1
GET /api/handoffs        4 listings, auto-seeded, mode BOTH
GET /src/assets/images/titanium_smartphone_studio_1796314012084.jpg   200

POST /api/handoffs/:id/orders   -> AWAITING_PAYMENT
POST /api/orders/:id/pay        -> HELD
POST /api/orders/:id/release    -> RELEASED

POST /api/sessions              -> RUNNING 0/3
POST /api/sessions/:id/tick     -> 1/3, Success, spent 0.1
POST /api/sessions/:id/stop     -> COMPLETED
```

Headless Chromium against the same instance:

```text
/h/<listing>  Lock -> Pay with demo wallet -> "Funds secured" -> Release -> confirm
              -> "Settlement complete"      0 console errors
```

Zero-configuration check — `VERCEL=1`, every `FIBER_RPC_URL` / `PAYER_RPC_URL` / `DEMO_*` variable
unset (`.env.local` moved aside so Next cannot load it), fresh data dir:

```text
GET /api/health       status=ok demoMode=True asset=CKB fnn=0.10.1 channels=1
GET /api/handoffs     4 listings auto-seeded
orders                AWAITING_PAYMENT -> HELD -> RELEASED
sessions              RUNNING -> tick -> COMPLETED, spent 0.1
```

The first deployed build (before this default existed) answered `status: "degraded"` with
`fiber: null` because `FIBER_RPC_URL` fell back to `127.0.0.1:8227`. That is the failure this
default removes.

### Shared store (KV) — cold-start survival

A fake Redis REST endpoint on `127.0.0.1:8899` (GET/SET command arrays, bearer token) stood in for
Vercel KV. Two app processes were started against it with **different, empty** data directories,
i.e. the second run is a cold start:

```text
process A (DATA_DIR=./data/kv-a)   listings=4 open=4
                                   order ord_0f34c4fe5c534ecaa24bc259 -> RELEASED
process B (DATA_DIR=./data/kv-b)   total=4 open=3
                                   listing ho_acefd2a2bd6b4e5d8db5bbee -> SOLD
                                   order -> RELEASED
```

Nothing was copied between the two data directories, so B read the state from KV. Without KV the
same restart returns a fresh catalogue with different ids.

### Stable demo ids (no KV required)

Without a KV store, the catalogue is rebuilt per instance, so ids used to change on every cold
start and a page could outlive the listing it pointed at. Demo listings now use fixed ids:

```text
process A (DATA_DIR=./data/gen-a)  ho_demo_iphone, ho_demo_leica, ho_demo_rtx4090, ho_demo_coldcard
process B (DATA_DIR=./data/gen-b)  same four ids
GET /api/handoffs/ho_demo_leica    -> 200 on the fresh instance
consume all four, then list        -> ho_demo_iphone-2, ho_demo_leica-2, ... (restock generation)
```

An order still lives in the instance that created it, so a cold start between “pay” and “release”
can drop it; attaching KV removes that too.

The live deployment (`handoff-3.vercel.app`) was checked before and after the Vercel default:

```text
before  GET /api/health        status=degraded fiber=null
after   GET /api/health        status=ok demoMode=true fnn=0.10.1 channels=1
        GET /api/handoffs      4 listings, OPEN
        api flow               5 sequential create->pay->release runs, all 200
        browser                Lock->Pay->Release hangs when a cold start swaps the
                               instance between clicks (state is in /tmp)
```

Real mode after the refactor (FNN 0.10.1 on 8227/8237):

```json
{ "status": "ok", "demoMode": false, "fiber": { "version": "0.10.1", "channels": 3 } }
```

## Live deployment: KV proven by redeploy

The deployed project was checked across a real redeploy, build `66bd8a0`. `/api/health` now reports
the answering commit, which makes this check repeatable.

```text
before redeploy   ho_demo_iphone   SOLD   createdAt 2026-12-07T08:54:54.048Z
                  ho_demo_leica    OPEN   createdAt 2026-12-07T08:54:54.039Z
                  persistence probe (POST /api/handoffs)  createdAt 2026-12-07T09:04:41.143Z
                  ho_demo_leica    SOLD   (after a browser lock/pay/release run)

after redeploy    GET /api/health  commit=66bd8a0
                  ho_demo_iphone   SOLD   createdAt 2026-12-07T08:54:54.048Z
                  ho_demo_leica    SOLD   createdAt 2026-12-07T08:54:54.039Z
                  persistence probe still present
```

A fresh deployment starts with an empty `/tmp`, so it would have re-seeded every listing with a
`createdAt` at the new deploy's clock. The timestamps did not move, and a listing created through
the API survived, so the document is read from the external store.

```text
/api/fiber/status   demoMode=true, 1 ChannelReady channel
/ /rent /sell /matrix /h/ho_demo_coldcard   200
create -> pay -> release on the new build    AWAITING_PAYMENT -> HELD -> RELEASED
```

## Caveats that remain true

- The in-process rail is per server instance; a payment must be completed on the instance that
  created the invoice. Real Fiber mode has no such limit.
- Without a KV store, `/tmp` is per instance: orders, edits and uploaded photos reset on a cold
  start and the showcase listings re-seed. The deployed project has a store attached, so this does
  not apply there.
- Nothing settles on CKB in demo mode.
- Vercel import still needs **Root Directory = `handoff`**; that is a project setting, not a file.
