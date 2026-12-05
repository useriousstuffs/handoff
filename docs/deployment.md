# Deployment

> **Status: not deployed.** There is no public URL for this project. This document describes what a
> deployment requires and the caveats we already know about — it is not a claim that one exists.

## Build and run

```bash
cd handoff
npm ci                 # or npm install
npm run check          # typecheck + lint + tests (recommended gate)
npm run build
npm run start          # http://localhost:3000
```

`next build` produces a standard `.next` output; there is no custom server.

## Host requirements

| Requirement | Why |
|---|---|
| Long-running Node process | The JSON store and the FNN connection are stateful; serverless functions are a poor fit |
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
[08-RUNBOOK.md](08-RUNBOOK.md). For a public deployment:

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
