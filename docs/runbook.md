# Runbook

## Prerequisites

- Node 24, npm 11, git (verified on this machine).
- Optional: Fiber FNN **v0.10.1** binaries (native) or Docker.
- Windows PowerShell. Use `curl.exe` (not the `curl` alias) for JSON examples.

---

## A. Local mock mode (default for development)

1. `npm install`
2. Copy `.env.example` → `.env.local` and set:

```
FIBER_RPC_URL=http://127.0.0.1:18227
PAYER_RPC_URL=http://127.0.0.1:18228
DEMO_MODE=true
DATA_DIR=./data
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

3. Terminal 1: `npm run mock:fiber` (starts escrow `18227` and payer `18228`).
4. Terminal 2: `npm run seed` then `npm run dev`.
5. Open `http://localhost:3000` → create handoff → open link → **Lock funds** → **Release**.
6. `npm run verify` runs the headless E2E flow.

The mock is **development-only**. The demo recording must show a real testnet payment.

---

## B. Real testnet mode

1. Install FNN v0.10.1 (PowerShell installer on https://www.fiber.world/ or Docker).
2. Create/import keys (never commit them). Fund both nodes:
   - CKB: https://faucet.nervos.org/
   - RUSD: https://testnet0815.stablepp.xyz/faucet
3. Start the **escrow node** on RPC `8227`, P2P `8228`.
4. Start the **payer node** on RPC `8237`, P2P `8238`.
5. Connect the escrow node to `bottle`:

```
curl.exe -s -X POST http://127.0.0.1:8227 -H "Content-Type: application/json" -d '{"jsonrpc":"2.0","id":1,"method":"connect_peer","params":[{"address":"/dns4/bottle.fiber.channel/tcp/8119/p2p/QmXen3eUHhywmutEzydCsW4hXBoeVmdET2FJvMX69XJ1Eo","save":true}]}'
```

6. Open a **500 CKB** channel, then send ~50 CKB to `bottle` (keysend) to create inbound liquidity.
7. For RUSD: open a **20 RUSD** channel with `funding_udt_type_script`, then send 2–5 RUSD
   to `bottle` to create inbound RUSD liquidity. **Currently blocked:** the Stable++ faucet
   cannot send RUSD (contract error 26), so no RUSD channel can be funded —
   `evidence/2026-12-04-rusd-blocked.md`.
8. Verify `list_channels` shows `ChannelReady` and the expected local/remote balances.
   A restarted node does **not** remember its direct peer: `list_peers` must show the other
   node, or a payment fails with `max outbound liquidity 0` (`INSUFFICIENT_LIQUIDITY`) even
   though the channel holds funds. The e2e scripts reconnect both directions themselves
   (`scripts/lib/real-peers.mjs`; override with `ESCROW_P2P` / `PAYER_P2P`), and the same
   `connect_peer` call fixes it by hand — `{ pubkey, address: "/ip4/127.0.0.1/tcp/8238",
   save: true }` on the escrow node and the mirror on the payer.
9. Set `.env.local` URLs/tokens; `DEMO_MODE=false` (or keep a demo payer node).
10. Run the verification checklist in `fiber-reference.md` §9. Save evidence in `docs/evidence/`.

---

## C. Useful curl commands

```bash
# node info
curl.exe -s -X POST http://127.0.0.1:8227 -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":1,"method":"node_info","params":[]}'

# list channels
curl.exe -s -X POST http://127.0.0.1:8227 -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":2,"method":"list_channels","params":[{}]}'

# create a CKB hold invoice (0.5 CKB = 0x2FAF080; payment_hash is 32 random bytes)
# Drop udt_type_script for CKB; add it only for an RUSD deployment.
curl.exe -s -X POST http://127.0.0.1:8227 -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":3,"method":"new_invoice","params":[{"amount":"0x2FAF080","currency":"Fibt","description":"Handoff demo","payment_hash":"0x<32-byte-hash>","hash_algorithm":"sha256","expiry":"0x384","final_expiry_delta":"0x5265C00","allow_trampoline_routing":true}]}'

# get invoice
curl.exe -s -X POST http://127.0.0.1:8227 -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":4,"method":"get_invoice","params":[{"payment_hash":"0x<32-byte-hash>"}]}'

# settle
curl.exe -s -X POST http://127.0.0.1:8227 -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":5,"method":"settle_invoice","params":[{"payment_hash":"0x<32-byte-hash>","payment_preimage":"0x<32-byte-preimage>"}]}'

# meter tick: invoice-free keysend from the payer node to the merchant node
# (target_pubkey comes from node_info on 8227; 0.5 CKB = 0x2FAF080)
curl.exe -s -X POST http://127.0.0.1:8237 -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":6,"method":"send_payment","params":[{"target_pubkey":"0x<merchant-pubkey>","amount":"0x2FAF080","keysend":true,"max_fee_amount":"0x989680","timeout":"0x5A"}]}'

# app-side meter (needs the Next.js app running)
curl.exe -s -X POST http://127.0.0.1:3000/api/sessions -H "Content-Type: application/json" \
  -d '{"handoffId":"ho_...","maxUnits":4}'
curl.exe -s -X POST http://127.0.0.1:3000/api/sessions/ses_.../tick
curl.exe -s -X POST http://127.0.0.1:3000/api/sessions/ses_.../stop
curl.exe -s "http://127.0.0.1:3000/api/sessions?handoffId=ho_..."
```

Notes: `expiry` is **seconds** in hex (`0x384` = 900s). `final_expiry_delta` is
**milliseconds** in hex (`0x5265C00` = 86,400,000 ms = 24h). The RPC validates it against
`MIN_TLC_EXPIRY_DELTA` = 9,600,000 ms and a 14-day maximum (`rpc/invoice.rs:242-252`); the
struct doc comment's "16 hours" is not what the check uses. Amounts are base units in hex.
A keysend tick is irreversible: there is no invoice to cancel.

---

## D. Troubleshooting

| Symptom | Fix |
|---|---|
| `503` from local RPC | Set `NO_PROXY=127.0.0.1,localhost` |
| `connection refused` | Check node is running and `FIBER_RPC_URL` is correct |
| `insufficient liquidity` | Send a small payment to the relay to shift balance; check `list_channels` |
| `invoice expired` | Create a new invoice/order; shorten the payment window |
| Channel not `ChannelReady` | Wait for on-chain confirmation; check funding tx |
| RUSD mismatch | Verify the exact `udt_type_script` from config |
| Preimage mismatch | Recompute `sha256(preimage)`; ensure lowercase/`0x` normalization |
| Port conflict | Change RPC/P2P ports in `config.yml` and `.env.local` |
| PowerShell JSON errors | Use `curl.exe` and single quotes around JSON |
| Node store migration error | Back up store/key; follow v0.10.1 migration notes |

---

## E. Deployment (demo)

- One small Linux VPS (2 GB RAM) with Docker Compose:
  - `web` (Next.js, port 3000, TLS reverse proxy)
  - `escrow` (FNN v0.10.1, RPC bound to localhost, P2P reachable)
  - `payer` (FNN v0.10.1, demo only)
- Firewall: expose 80/443 for the web app; keep RPC private; expose P2P only if needed.
- Volumes: `fiber/store`, `ckb/key`, `data/`.
- Restart policy: `unless-stopped`.
- Backups: store + key. Losing channel state can lose funds.

Vercel can host the Next.js app, but **not** the FNN node. For the MVP, keep both on one VPS.

---

## F. Reset

- Mock: stop `mock:fiber`, delete `data/db.json`, `npm run seed`.
- App: delete `data/db.json`, `npm run seed`.
- Real node: **do not** delete `fiber/store` or `ckb/key` unless you intend to abandon channels.

---

## G. Real FNN v0.10.1 smoke test (CKB)

This was verified on Windows on 2026-12-04; see
[`evidence/2026-12-04-real-testnet.md`](evidence/2026-12-04-real-testnet.md).

1. Download `fnn_v0.10.1-x86_64-windows.tar.gz` and extract `fnn.exe`, `fnn-cli.exe`,
   `config/testnet/config.yml`.
2. Create two node dirs, each with `data/ckb/key` (64-hex private key) and a config:
   escrow RPC `8227`/P2P `8228`, payer RPC `8237`/P2P `8238`; set unique
   `announced_node_name` and a reachable `announced_addrs`.
3. Start both with the matching `FIBER_SECRET_KEY_PASSWORD`.
4. Fund both addresses from `https://faucet.nervos.org/` (API:
   `POST https://faucet-api.nervos.org/claim_events` with
   `{"claim_event":{"address_hash":"ckt1...","amount":"100000"}}`).
5. Connect the peers directly and open a 500 CKB channel:
   `fnn-cli --url http://127.0.0.1:8237 channel open_channel --pubkey <escrow> --funding-amount 50000000000 --public false`.
6. Wait for `ChannelReady`, then create a hold invoice (`new_invoice`, `payment_hash`,
   `hash_algorithm: sha256`, `final_expiry_delta: 0x5265C00`), pay it from the payer,
   confirm `Received` / `Inflight`, then `settle_invoice` or `cancel_invoice`.

**Public relay caveat:** on this Windows host `bottle`/`bracer` accepted TCP but never
completed Fiber `Init`. A local direct pair worked. Use a VPS with a public announced
address for public routing.

**Key provisioning and password rule.** FNN does not generate a key: place a plaintext
64-hex key (no `0x`) at `<base-dir>/ckb/key` and it encrypts the file on first start
using `FIBER_SECRET_KEY_PASSWORD` (docs: "the node will automatically encrypt the
plaintext key file … After this, the ckb/key file will be in encrypted binary format").
Every restart needs that same password. If it is lost, the identity is unrecoverable —
this happened to the payer node on 2026-12-05 and it was re-provisioned with a new key
(pubkey `0391829f9cb468d9a2c63b7a5cfe0df0e0c0618539c1ca86ae1c71f738c87c7389`,
100 CKB private channel `0x4f32ebb8…`). Keep `data/` backed up.

**Public channel required.** A private channel routes while both nodes stay up, but
after a restart the graph edge disappears and payments fail with
`Insufficient balance: max outbound liquidity 0`. Reopen with `--public true` (and
`connect_peer` first if RPC says "waiting for peer to send Init message").

## G2. Real mode through the product

```powershell
cd handoff
npm run seed          # asset-aware prices: CKB 0.5/1.25/3.4/0.82, RUSD 5/1250/3400/820
npm run serve:real    # app -> escrow 8227 / payer 8237, DEMO_MODE=false, DEMO_ASSET=CKB
npm run e2e:real      # create -> order -> pay -> HELD -> release, asserts Paid/Success
```

Verified on 2026-12-04: [`evidence/2026-12-04-real-app-e2e.md`](evidence/2026-12-04-real-app-e2e.md).
`DEMO_PAYER=false` disables the in-app payer for a public deployment; the recipient
would then pay the invoice from their own wallet.

## H. Evidence

For every real testnet run, create `docs/evidence/YYYY-MM-DD-<flow>.md` with:

- commands run,
- payment hashes and invoice addresses,
- invoice/payment status transitions,
- screenshots or terminal excerpts,
- what was real vs mocked.
