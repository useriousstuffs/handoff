# Getting Started

Two ways to run Handoff:

- **Mock rail** (recommended) — no funds, no Fiber node, works offline after `npm install`.
- **Real testnet** — two FNN v0.10.1 nodes, funded from the CKB faucet, one open channel.

The app lives in [`handoff/`](../handoff). All commands below run from there unless stated.

## Prerequisites

| Tool | Version | Notes |
|---|---|---|
| Node.js | **20.9+** (developed on 24) | `node -v` |
| npm | 10+ | ships with Node |
| FNN binaries | v0.10.1 | only for real mode ([download](https://github.com/nervosnetwork/fiber/releases)) |
| CKB testnet funds | 100,000 CKB per node | only for real mode — [faucet](https://faucet.nervos.org/) |

No database, Docker, browser wallet or API key is required.

## 1. Install

```bash
git clone <this-repository>
cd handoff
npm install
```

## 2. Mock rail

```bash
# terminal 1
npm run mock:fiber        # JSON-RPC simulator on 18227 (escrow) and 18228 (payer)

# terminal 2
npm run seed              # four listings, prices depend on DEMO_ASSET
npm run dev               # http://localhost:3000
```

Walk the loop: **Seller desk → create a listing → Preview as buyer → Lock → Pay with demo wallet →
Funds secured → Release**, then repeat with **Cancel and refund**.

Useful checks:

```bash
curl -s http://localhost:3000/api/health        # rail + asset + channel summary
curl -s http://localhost:3000/api/fiber/status  # FNN version, channels, demoPayer
npm run check                                   # typecheck + lint + 89 tests
npm run verify                                  # mock end-to-end (release/cancel/expiry)
npm run smoke:photos                            # upload + serve + min-2 photo rule
npm run build && npm run start                  # production build on :3000
```

`npm run verify` starts its own mock on 18227, so stop `npm run mock:fiber` first if you see
`EADDRINUSE`.

## 3. Environment

```bash
cp .env.example .env.local
```

The defaults are correct for the mock rail. Every variable is documented in the
[root README](../README.md#configuration). Notes:

- The rail is chosen by `FIBER_RPC_URL`: the default `http://127.0.0.1:18227` is the mock,
  `demo` runs it in process, and `npm run serve:real` points at the real node on `8227`.
  `DEMO_MODE` only labels the deployment as a demo.
- `DEMO_PAYER=false` hides the in-app payer; the receipt then offers the invoice to copy into
  an external wallet instead.
- `DEMO_ASSET=UDT` additionally requires `UDT_TYPE_SCRIPT` (the `RUSD` name and
  `RUSD_TYPE_SCRIPT` still work as legacy aliases; the mock placeholder is invalid on purpose).
- Never commit `.env.local`, `data/ckb/key` or `fiber/store`.

## 4. Real testnet mode

Node installation, faucet claims, channel opening and the exact commands are in the
[runbook](runbook.md). Summary:

```powershell
# escrow node: RPC 8227 / P2P 8228 · payer node: RPC 8237 / P2P 8238
cd handoff
npm run seed            # writes listings priced in CKB
npm run serve:real      # app on :3000 against the real nodes
npm run e2e:real        # create → pay → HELD → release   (0.5 CKB)
npm run e2e:real:cancel # create → pay → HELD → refund    (0.5 CKB, returned)
npm run e2e:meter       # meter: start → duplicate-start 409 → 3 keysend ticks → stop (0.5 CKB/unit)
```

`serve:real` sets `DEMO_MODE=false`, `DEMO_PAYER=true`, `DEMO_ASSET=CKB`.

Before running the scripts, confirm:

```bash
curl -s -X POST http://127.0.0.1:8227 -H 'content-type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"node_info","params":[]}' | head -c 400
```

## Troubleshooting

| Symptom | Cause and fix |
|---|---|
| `EADDRINUSE 127.0.0.1:18227` | The mock is already running (or `npm run verify` is). Stop one. |
| UI shows "payment rail unavailable" | `npm run mock:fiber` is not running, or `FIBER_RPC_URL` points at a dead node. |
| `403 The demo payer is disabled` | `DEMO_PAYER=false`; either enable it or pay the invoice from a wallet. |
| `409 Not enough liquidity` | Real mode: the payer's outbound channel balance is too small, or the route cannot be built. Check `list_channels` and the [runbook](runbook.md). |
| `409 This payment request is still payable` | Expiry refused to mark an order `EXPIRED` because the invoice could still be paid — refresh the order instead. |
| Second `next dev` refuses to start | Next 16 allows one dev server per project directory; stop the other one or use `next start` on another port. |
| Env changes have no effect | `.env.local` must live in `handoff/`; restart the dev server after editing. |
| Photos are rejected on upload | Each file must be JPEG, PNG or WebP and 5 MB or smaller; the listing needs at least two. Files are written to `DATA_DIR/uploads`, so the directory must be writable. |
| RUSD claims fail with contract error 26 | External Stable++ faucet bug — see [evidence/2026-12-04-rusd-blocked.md](evidence/2026-12-04-rusd-blocked.md). Use the CKB rail. |
| Type errors after pulling | `npm install` again, then `npm run typecheck`. |
