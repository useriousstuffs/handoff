# 05 — Resources

> Use this page before searching the web. Every link here is either official or verified prior art.

---

## Official Fiber

| Resource | URL | Use for |
|---|---|---|
| Fiber docs | https://www.fiber.world/docs | Overview, concepts, tutorials |
| How Fiber works | https://www.fiber.world/docs/how-it-works | Mental model, channels, routing |
| Run a node | https://www.fiber.world/docs/quick-start/run-a-node | Install, config, testnet |
| Native node (Docker) | https://www.fiber.world/docs/quick-start/run-a-node/docker | Deployment |
| WASM node | https://www.fiber.world/docs/quick-start/run-a-node/fiberjs | Browser wallet path |
| Basic transfer | https://www.fiber.world/docs/quick-start/basic-transfer | First channel + payment |
| Stablecoin transfer | https://www.fiber.world/docs/quick-start/transfer-stablecoin | RUSD channel/invoice |
| Multi-hop transfer | https://www.fiber.world/docs/quick-start/multi-hop-transfer | Public relays |
| Network resources | https://www.fiber.world/docs/quick-start/network-resources | Public nodes, faucets, minimums |
| Toolchain | https://www.fiber.world/docs/build/toolchain | SDKs, runtimes, decision guide |
| Hold invoice tutorial | https://www.fiber.world/docs/build/hold-invoice | The core mechanic |
| RUSD tutorial | https://www.fiber.world/docs/build/rusd-payment | UDT script, funding, payment |
| Interactive tutorials | https://www.fiber.world/docs/build/interactive-tutorials | 9 live testnet labs |
| RPC overview | https://www.fiber.world/docs/api-reference | JSON-RPC format, auth, modules |
| Payment module | https://www.fiber.world/docs/api-reference/payment | `send_payment`, `get_payment` |
| Showcase | https://www.fiber.world/showcase | Prior art; avoid duplicates |
| GitHub (v0.10.1) | https://github.com/nervosnetwork/fiber/tree/v0.10.1 | Source of truth |
| JSON types | https://github.com/nervosnetwork/fiber/tree/v0.10.1/crates/fiber-json-types/src | Exact RPC schemas |
| Releases | https://github.com/nervosnetwork/fiber/releases | Binaries, changelog |

---

## SDKs and libraries

| Package | Use | Link |
|---|---|---|
| `@ckb-ccc/fiber` | Official TS client over HTTP RPC | https://www.fiber.world/docs/build/sdk/js |
| `@nervosnetwork/fiber-js` | Browser WASM node | https://www.npmjs.com/package/@nervosnetwork/fiber-js |
| `@ckb-ccc/ccc` | CKB wallet/transaction/asset handling | https://docs.ckbccc.com/ |
| `@fiber-pay/sdk` | Community typed SDK (node + browser) | https://github.com/RetricSu/fiber-pay |
| `@fiber-pay/react` | Community React hooks/components | https://github.com/RetricSu/fiber-pay |

For Handoff: use a **thin typed JSON-RPC client** in `lib/fiber` first. Add `@ckb-ccc/fiber` only if it reduces code and is verified against v0.10.1.

---

## Testnet tools

| Tool | URL |
|---|---|
| CKB faucet | https://faucet.nervos.org/ |
| RUSD faucet (Stable++) | https://testnet0815.stablepp.xyz/faucet |
| cWBTC faucet | https://faucet-cwbtc.ckb.dev |
| CKB testnet explorer (Aggron) | https://explorer.nervos.org/aggron |
| Fiber dashboard | https://dashboard.fiber.channel/nodes |
| Build on CKB Telegram | https://t.me/+FpFa74ubID4xNzg0 |

---

## Community and prior art

| Resource | URL |
|---|---|
| Official announcement | https://talk.nervos.org/t/11371 |
| Fiber infrastructure roundup (66 projects) | https://talk.nervos.org/t/10561 |
| Fiber infrastructure results (Clasp won) | https://talk.nervos.org/t/10671 |
| Opportunity map | https://talk.nervos.org/t/10665 |
| Fiber build docs repo | https://github.com/RetricSu/fiber-hackathon-docs |
| Contact | neon@nervos.community |

---

## Prior art and competition

| Project | What it is | Why it matters |
|---|---|---|
| **Twine** | Non-custodial P2P CKB/fiat on Nostr + Fiber, hold invoices, solvers | Adjacent; differentiate goods escrow vs currency exchange |
| **Clasp** | Wallet policy engine + allow-listed Fiber gateway (infra winner) | Reusable pattern for scoped node access |
| **Trickle** | Budget-capped streaming micropayments | Metering primitive |
| **MeterNet** | Pay-per-MB Wi-Fi hotspots | Metered services prior art |
| **FiberPass** | Prepaid, revocable payment sessions | Customer-side spending limits |
| **FiberGate / FiberFlow** | Merchant payment gateways | Checkout prior art |
| **Fiber Escrow** | Hold-invoice escrow demo | Closest primitive; ours is a product/vertical |
| **Escrow.com** | Fiat escrow, ~3%+ | The incumbent we undercut |
| **Zedify / Dular** | Nigerian e-commerce / payment UX | Market context |

---

## What to use for what

- **Exact RPC field names:** `crates/fiber-json-types/src/*.rs` in v0.10.1.
- **How to create a hold invoice:** `docs/build/hold-invoice` + `crates/fiber-lib/src/rpc/invoice.rs`.
- **RUSD identifier:** v0.10.1 testnet config + `docs/build/rusd-payment`.
- **Channel/liquidity setup:** `docs/quick-start/network-resources` + `transfer-stablecoin`.
- **Browser wallet:** `docs/quick-start/run-a-node/fiberjs`.
- **Judging patterns:** infra roundup + results.
- **Avoid:** blog posts/LLM answers that contradict the v0.10.1 source; older v0.8 tutorials without checking field names.

---

## Do not use

- Mainnet keys or funds.
- Guessed RUSD type scripts (truncated values from screenshots).
- Unauthenticated public RPC.
- Deprecated `fnn-migrate` instructions (v0.9.0+ has built-in migration).
- Any API field that is not in `fiber-json-types` for v0.10.1.
