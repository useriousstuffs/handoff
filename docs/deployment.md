# Deployment

> **Status: not yet deployed.** There is no public URL for this project. This document describes
> the two supported shapes — a serverless demo on Vercel, and a long-running server with real
> Fiber nodes — plus the caveats we already know about.

## Vercel (hosted demo)

The repository is a docs repo with the app in `handoff/`, so the Vercel import needs one field:
**Root Directory = `handoff`**. Everything else is detected.

1. **Add New Project** → import `useriousstuffs/handoff`.
2. Set **Root Directory** to `handoff`. Framework preset stays **Next.js**; build and install
   commands stay default.
3. Deploy. No environment variables are required.

On Vercel the defaults already are: `FIBER_RPC_URL=demo`, `PAYER_RPC_URL=demo`, `DEMO_MODE=true`,
`DEMO_PAYER=true`, `DEMO_ASSET=CKB`, `DATA_DIR=/tmp/handoff`, `DEMO_AUTOSEED=true`. Add any of
them explicitly only to override:

```dotenv
FIBER_RPC_URL=demo          # in-process rail, no node and no network
PAYER_RPC_URL=demo
DEMO_MODE=true
DEMO_PAYER=true
DEMO_ASSET=CKB
NEXT_PUBLIC_APP_URL=https://<project>.vercel.app
```

`DATA_DIR` defaults to `/tmp/handoff` because the project directory is read-only there, and
`DEMO_AUTOSEED` seeds the four showcase listings on the first request, using photos that ship in
`public/`, so the catalogue is never blank.

What works on that deployment: the catalogue, listing pages, seller desk (including photo upload),
escrow lock → pay → release, cancel, meter start/ticks/stop, the proof drawer and the state matrix.

Know what it is:

| Caveat | Effect |
|---|---|
| `demo` rail is in-process, one per instance | A payment must be completed on the instance that created the invoice. A single browser session normally stays on one warm instance; a cold start between two clicks can surface `invoice not found`. Real Fiber mode does not have this limit. |
| `/tmp` is ephemeral | Each cold start begins with an empty store and re-seeds the listings. Orders, edits and uploaded photos do not survive a restart or redeploy — unless a KV store is configured (below). |
| Listings are consumed by releases | A release marks the listing `SOLD`. When no `OPEN` listing remains, the next catalogue read seeds four fresh ones, so the demo never runs dry. |
| Demo listings age | A showcase listing keeps the window it seeded with. Once that window passes, the next catalogue read moves it to the next window, so a judge is never asked to meet at a past date. |
| Abandoned locks | A lock that is never paid expires after 15 minutes. The next read of that listing closes the order and re-opens the listing, so a walk-away cannot leave it `RESERVED`. |
| No real payments | The demo rail simulates FNN; nothing settles on CKB. The UI reports the rail through `/api/fiber/status` (`demoMode: true`). |
| Uploaded photos | Written to `/tmp/handoff/uploads`; served only while that instance lives. Seeded listings use bundled images, so they always render. |

To run **real Fiber** from Vercel, replace the two `demo` values with publicly reachable FNN
endpoints (with `FIBER_RPC_TOKEN` / `PAYER_RPC_TOKEN`) and set `DEMO_MODE=false`. The nodes must be
reachable from the internet — see [Fiber node setup](#fiber-node-setup) below.

### Persistence on Vercel (optional KV)

Without a shared store the JSON document lives in `/tmp`, so a cold start returns an empty
catalogue (re-seeded with new ids) and any open order disappears. That is fine for a quick look
and not fine for a demo a judge walks through slowly.

Attach a KV store and the whole document moves behind it, no code change:

1. Vercel → your project → **Storage** → **Create Database** → **Upstash for Redis** (free tier is
   enough), or add the Upstash integration from the Marketplace.
2. Connect it to the project. Vercel injects `KV_REST_API_URL` and `KV_REST_API_TOKEN`
   (Upstash injects `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN`); either pair is read.
3. Redeploy.

`lib/db/store.ts` then reads and writes one key (`handoff:db`) over the REST API instead of the
file. Writes are last-write-wins, which is acceptable for a demo store and documented in
[architecture.md](architecture.md); a real deployment still needs a database with transactions.

#### Verify the shared store is active

A link being present is not proof — a warm instance answers from its own file. Prove it across a
redeploy, which replaces every function instance:

```bash
# 1. note a listing id and its createdAt
curl -s https://<host>/api/handoffs | jq '.data.handoffs[] | {id, status, createdAt}'

# 2. redeploy (Deployments -> Redeploy, or push any commit)
# 3. ask again
curl -s https://<host>/api/handoffs | jq '.data.handoffs[] | {id, status, createdAt}'
```

Same ids **and the same `createdAt`** after the redeploy means the document came from KV. Without
KV the store is a fresh `/tmp`, so the ids are re-seeded and every `createdAt` moves to the new
deploy's clock.

## Build and run

```bash
cd handoff
npm ci                 # or npm install
npm run check          # typecheck + lint + tests (recommended gate)
npm run build
npm run start          # http://localhost:3000
```

`next build` produces a standard `.next` output; there is no custom server.

## Host requirements (real Fiber mode)

| Requirement | Why |
|---|---|
| Long-running Node process | A real FNN connection and the JSON store are stateful; serverless functions are a poor fit for this mode |
| Persistent volume | `DATA_DIR` (default `./data`) holds `db.json` **and** `uploads/`; without a volume every redeploy wipes orders and listing photos |
| Network access to FNN | `FIBER_RPC_URL` must reach the merchant node; `PAYER_RPC_URL` must reach the payer node (or set `DEMO_PAYER=false`) |
| Fiber node with a public address | For real users, the merchant node should be reachable over public relays — run it on a VPS, not a laptop |
| TLS | Standard HTTPS for the app; required if you put RPC behind a proxy |
| Secret storage | `FIBER_RPC_TOKEN` / `PAYER_RPC_TOKEN` from the platform's secret manager, never in git |

## Production environment

Copy [`handoff/.env.example`](../handoff/.env.example) and set, at minimum:

```dotenv
DEMO_MODE=false
DEMO_ASSET=CKB
DEMO_PAYER=false                 # public deployments: buyers pay from their own wallet
FIBER_RPC_URL=https://fiber.example.com   # merchant node (or a private tunnel)
FIBER_RPC_TOKEN=<secret>
DATA_DIR=/var/lib/handoff
NEXT_PUBLIC_APP_URL=https://handoff.example.com
```

`DEMO_PAYER=true` keeps the platform-paid demo button; only use it for controlled demos, and label
it as the design already does.

## Fiber node setup

The node side (install, keys, faucet, channel open, troubleshooting) is documented in
[runbook.md](runbook.md). For a public deployment:

1. Run the merchant node on a host with a public IP and a real `announced_addrs`.
2. Fund it from the CKB faucet and open a **public** channel with the payer node (public channels
   survive restarts; a private channel loses its graph edge and payments fail with
   `max outbound liquidity 0`).
3. Put RPC behind a private network or a token-authenticated proxy.

## Post-deploy verification

```bash
curl -s https://<host>/api/health | jq
curl -s https://<host>/api/fiber/status | jq
```

Expected: `ok: true`, the FNN version, `asset`, and at least one `ChannelReady` channel funding the
configured asset. Then walk the loop once with a small amount and confirm the invoice moves
`Open → Received → Paid` on the node.

## Rollback and data

- The app is stateless apart from `DATA_DIR`; redeploying the previous build is safe.
- Back up `db.json` before a deploy that changes the store shape. There are no migrations yet.
- Channel state and keys live on the node, not in the app — the node must be backed up separately
  (see the runbook's backup notes).

## Known limitations for production

- JSON storage is single-process and last-write-wins; move to a database before real traffic.
- Uploaded photos live on the local filesystem, not object storage; a multi-instance deployment needs
  shared storage or a move to S3-compatible buckets.
- No rate limiting, no authentication, no audit log.
- Public relay routing was not achieved on the development machine (needs the VPS above).
- RUSD cannot be offered until the Stable++ faucet is fixed.
