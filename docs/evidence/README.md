# Evidence

Each file records a run that was actually executed: the commands, the output, and the
identifiers (payment hashes, invoice and payment statuses, channel balances). Dated files are
not rewritten; a later change gets a new file.

## Money moved on testnet

| File | Proves |
|---|---|
| [2026-12-04-real-testnet.md](2026-12-04-real-testnet.md) | Two funded FNN v0.10.1 nodes, a public CKB channel, a hold invoice `Received → Paid` on settle and `Received → Cancelled` on refund; channel balances moved on-chain |
| [2026-12-04-real-app-e2e.md](2026-12-04-real-app-e2e.md) | The product itself, not a script, completed create → pay → `HELD` → release on testnet (`Paid` / `Success`) |
| [2026-12-04-final-e2e.md](2026-12-04-final-e2e.md) | Final settle and refund through the product's HTTP API, with the payment hashes |
| [2026-12-05-meter-mode.md](2026-12-05-meter-mode.md) | Meter mode: three keysend ticks, `METER=PASS`, payer and merchant deltas; why a one-way channel was rejected |
| [2026-12-05-seller-payout.md](2026-12-05-seller-payout.md) | Seller payout: invoice parsed and validated for the exact net, paid at release, `PAYOUT=PASS` |
| [2026-12-07-cwbtc-udt-rail.md](2026-12-07-cwbtc-udt-rail.md) | The token (UDT) rail with testnet cWBTC: 20-token channel, hold settlement, refund, and the same flow through the product API |
| [2026-12-08-real-e2e-rerun.md](2026-12-08-real-e2e-rerun.md) | All four real-mode scripts re-run after a node restart: escrow, refund, meter and payout pass; records the stale listing body and the forgotten-peer failure they exposed |
| [real-testnet-check.json](real-testnet-check.json) | Machine-readable snapshot of a real testnet run |

## Product behaviour

| File | Proves |
|---|---|
| [2026-12-04-listing-photos.md](2026-12-04-listing-photos.md) | Photo uploads: byte sniffing, the 2–6 rule, traversal rejection, serving |
| [2026-12-05-asset-guard.md](2026-12-05-asset-guard.md) | One asset per deployment: a mismatched listing gets `409` before any invoice is minted |
| [2026-12-07-wallet-identity.md](2026-12-07-wallet-identity.md) | Wallet identity: CCC connector, address validation, stored on the order and shown on the receipt (identity only, not the payer) |

## Protocol and deployment

| File | Proves |
|---|---|
| [2026-12-05-fiber-api-audit.md](2026-12-05-fiber-api-audit.md) | Every Fiber RPC field and unit the app relies on, checked against FNN v0.10.1 source |
| [2026-12-05-vercel-demo-rail.md](2026-12-05-vercel-demo-rail.md) | The hosted demo: in-process rail, auto-seeded listings, KV-backed store surviving a redeploy |
| [2026-12-04-rusd-blocked.md](2026-12-04-rusd-blocked.md) | Why the Stable++ RUSD token is not demoed: its faucet fails every claim with contract error 26 |