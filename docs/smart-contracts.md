# Smart Contracts and On-Chain Integration

**Read this first:** this repository contains **no smart-contract source and no deployment
scripts**, because the team did not write or deploy any contracts. Handoff is an application on top
of the Fiber Network protocol. This page documents exactly which chain, scripts and assets are
involved, so the boundary between protocol-provided logic and project code is explicit.

## What exists

| Thing | Exists? | Detail |
|---|---|---|
| Custom CKB scripts written by us | No | Nothing in this repository compiles or deploys a script |
| Custom contract addresses | No | None to publish |
| Fiber protocol scripts | Dependency | Executed by the FNN node, not by app code |
| CKB testnet channel | Yes | 300 CKB public channel, `ChannelReady` |
| RUSD UDT | Third-party | Stable++'s type script; faucet currently broken |
| Wallet SDK integration | No | The demo payer is a node-side wallet |

## Network

| Item | Value |
|---|---|
| Chain | CKB **testnet** (Pudge) |
| Chain hash | `0x10639e0895502b5688a6be8cf69460d76541bfa4821629d86d62ba0aae3f9606` |
| Node software | Fiber Network Node **v0.10.1** (`fnn`, `fnn-cli`) |
| CKB RPC (evidence) | `https://testnet.ckbapp.dev/` |
| Explorer | https://pudge.explorer.nervos.org/ |
| Faucet | https://faucet.nervos.org/ |

The app derives the invoice currency from this hash (`handoff/lib/fiber/chain.ts`): mainnet →
`Fibb`, testnet → `Fibt`, anything else → `Fibd`. There is no hardcoded network in the payment path.

## Protocol scripts (not ours)

Fiber channels are enforced by scripts shipped with the protocol — funding lock, commitment lock
and simple UDT — maintained in [nervosnetwork/fiber-scripts](https://github.com/nervosnetwork/fiber-scripts).
The node loads and runs them; the application never builds a CKB transaction. There is no escrow
contract to point to: the hold invoice is a protocol-level conditional payment, settled by the
channel's commitment script.

## Assets

| Asset | How it is identified | Status |
|---|---|---|
| CKB (`Fibt`) | native; no type script | Used for the verified demo |
| RUSD | UDT type script `code_hash 0x1142755a…f21a`, `args 0x878fcc6f…439b` | Supported in code; **blocked** by the Stable++ faucet (contract error 26, even a 1 RUSD self-transfer) |

Both use 8 decimals. Evidence for RUSD decimals: the faucet cell holds
`55,206,000,000,000` base units = `552,060.00000000` RUSD.

## Public testnet artefacts

Read from the running nodes on 2026-12-05.

| Item | Value |
|---|---|
| Escrow node address | `ckt1qzda0cr08m85hc8jlnfp3zer7xulejywt49kt2rr0vthywaa50xwsqdlsp4ghcdgdsc4camcqy5cr83dhgehj6gc03ka8` |
| Escrow node pubkey | `02bb8f260c127f1d58117cfe2fa13de73e8faa4b78d9bd97c0673d9492d5b2c069` |
| Payer node address | `ckt1qzda0cr08m85hc8jlnfp3zer7xulejywt49kt2rr0vthywaa50xwsq0wukwukm8kezrqhtdjr4aru46fvkzz6nquyh2ke` |
| Payer node pubkey | `0391829f9cb468d9a2c63b7a5cfe0df0e0c0618539c1ca86ae1c71f738c87c7389` |
| Active channel | `0x4f32ebb8c244bba348a2029baccfd1bd70c66a54740a51522133acc88a004d84` — private, 100 CKB, `ChannelReady` |
| Funding tx | [`0xa50139df…2926e`](https://pudge.explorer.nervos.org/transaction/0xa50139df68bba78bad29fcc1a4a8e63637cadae913c971278765cdc44612926e) — committed (public channel `0x847f01ad…`) |
| Legacy public channel | `0x847f01ad8e28a4db9fedba8254c739155a6818c05b78d6eeab0be79979d6659f`, 200 CKB — counterparty is the retired payer key |
| Legacy private channel | `0xa109cae2e53d5afdcf751e173831f94b62ce71d832b5e5bcdda3e3b7c6ade735`, 400 CKB — same retired counterparty |

The payer was re-provisioned on 2026-12-05 after its key password was lost, so only the 100 CKB
channel is usable for payments. The two legacy channels stay `ChannelReady` but their counterparty
cannot sign. See `runbook.md` §G for the provisioning rule.

These are public testnet identifiers. The corresponding private keys live only in the local
`data/ckb/key` files and are gitignored.

## Interactions used

| RPC method | Purpose in Handoff |
|---|---|
| `node_info` | Version, pubkey, **chain hash** (currency), channel count |
| `new_invoice` | Create the hold invoice (`payment_hash`, `expiry` seconds, `final_expiry_delta` ms) |
| `get_invoice` | Merchant-side truth: `Open` / `Received` / `Paid` / `Cancelled` / `Expired` |
| `send_payment` | Payer locks the TLC (`max_fee_amount`, `timeout`) |
| `get_payment` | Sender-side progress (`Created` → `Inflight` → `Success` / `Failed`) |
| `settle_invoice` | Reveals the preimage; settles the hold |
| `cancel_invoice` | Rejects the held TLC (allowed in `Open`, `Received`, `Expired`) |
| `list_channels` | Balances and channel state shown by `/api/fiber/status` |
| `connect_peer`, `open_channel` | Used by the runbook scripts, not by the app |

Full schemas and units: [fiber-reference.md](fiber-reference.md). Verified protocol behaviour (including the
fact that `cancel_invoice` works after `Received` although a stale source comment says otherwise):
[evidence/2026-12-04-real-testnet.md](evidence/2026-12-04-real-testnet.md).

## Verified flows

| Flow | Payment hash | Result |
|---|---|---|
| Settle | `0x7e37f674174731b0f68cfb8bee8d799d6dadcfde460eb039cacf67f52f4e3fbb` | invoice `Paid`, payment `Success`, order `RELEASED` |
| Refund | `0x38c90b846233af0c608d7fd5476a01b7ef17c4e15e2de2f58ebdf2fefca5b391` | invoice `Cancelled`, payment `Failed`, order `CANCELLED`, listing re-opened |
| Settle (earlier) | `0x810d363bb4eb41c9dcbddd8f8a20d58014b259c7baae37b15796e67e240fa7d4` | `Paid` / `Success` |
| Settle (earlier) | `0xfaabc55f2eda0304bcb3dcda541b8fdee0c285bd63a6b1e0ac96b614e07cc212` | `Paid` / `Success` |

These are Fiber payment hashes, not CKB transaction hashes. Settlement is visible as a channel
balance change; the recorded amounts are in the evidence documents.

Settling or cancelling a hold invoice updates the channel off-chain. A CKB transaction is created
only when a channel is opened, closed or disputed.

## Wallet requirements

- **Demo:** none. The payer is a platform-hosted testnet node; the UI labels it
  "Testnet · Demo wallet".
- **Public deployment:** set `DEMO_PAYER=false` and let buyers pay the invoice from their own
  Fiber wallet (the QR/external-wallet screen is implemented).
- **Node operators:** keys are generated/read by FNN from `data/ckb/key` (gitignored).

## What would change with real contracts

If the product later needs on-chain reputation, disputes or multi-sig release, that would require
new CKB scripts and a deployment pipeline. Nothing like that exists today, and the README does not
claim it does.
