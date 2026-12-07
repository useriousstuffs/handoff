# Evidence — 2026-12-07 — Wallet identity (plan W0)

Scope, as written in `IMPLEMENTATION-PLAN.md` §6: "CCC React connector, JoyID sign-in, buyer
address stored on the order and shown in the receipt. Connect/disconnect works; address format
validated; no payment claim."

That is exactly what shipped. **Payments are unchanged**: the buyer still pays with the configured
platform payer / demo wallet. W1–W3 (browser Fiber node, `/wss/` peer, externally funded channel)
remain blocked on a public merchant node, so no payment claim is made here.

## What changed

| File | Change |
|---|---|
| `handoff/components/wallet-provider.tsx` | New. Wraps the client tree in the CCC `Provider` with `ccc.ClientPublicTestnet()`. |
| `handoff/design/components/WalletButton.tsx` | New. Connect opens the official connector; connected state shows the short address and a disconnect control. |
| `handoff/components/design-shell.tsx` | Provider mounted inside the existing client-only shell. |
| `handoff/design/components/TopBar.tsx` | Wallet button in the header. |
| `handoff/design/state/HandoffStore.tsx` | Holds `walletAddress` (not persisted) and sends it when an order is created. |
| `handoff/lib/http/validation.ts` | `createOrderSchema.buyerAddress` — CKB bech32 only (`ckb1…` / `ckt1…`), optional. |
| `handoff/lib/domain/orders.ts`, `lib/db/types.ts` | `createOrder(handoffId, buyerLabel, buyerAddress?)` stores it on the order. |
| `handoff/design/components/EscrowReceiptCard.tsx` | "Buyer wallet" row on the receipt when the order carries an address. |
| `handoff/package.json` | `@ckb-ccc/connector-react@2.3.1` (peer `react >=16`, satisfied by React 19). |

## Verification

```text
npm run check     tsc clean · eslint 0 problems · vitest 79/79 (14 files)
npm run build     succeeded with the connector in the client bundle
```

Headless Chromium against the production build (`:3000`, real FNN mode):

```text
/                       "Connect wallet" button present
click it                connector element mounts, dialog lists
                        Khie, JoyID Passkey, MetaMask, OKX Wallet, UniSat, UTXO Global Wallet
                        (screenshot: .ux-evidence/…/wallet-connect.png)
console                 0 errors
```

Order path, through the HTTP API and the rendered receipt:

```text
POST /api/handoffs/:id/orders { buyerAddress: "ckt1qzda0…eatkj0" }
   -> 200, order.buyerAddress = "ckt1qzda0…eatkj0"
POST same endpoint { buyerAddress: "not-an-address" }
   -> 400 VALIDATION_ERROR
/h/<id>                 receipt renders "BUYER WALLET ckt1qzda0…eatkj0"
```

Live deployment, build `e8e6045` (confirmed through `/api/health.commit`):

```text
GET  /                     "CONNECT WALLET" in the header
click                      CCC dialog opens with the six wallets above (live-wallet.png)
POST /api/handoffs/ho_demo_rtx4090/orders { buyerAddress }   -> 200, address stored
GET  /h/ho_demo_rtx4090    "BUYER WALLET ckt1qzda0…eatkj0" above "ESCROW SUM"
console                    0 errors
```

## Limits, stated plainly

- Signing in needs a real wallet (JoyID passkey, extension, …). The connector dialog and its wallet
  list are verified headlessly; the sign-in round-trip itself is not, and cannot be from CI.
- The address is identity metadata only. It is not used to fund, sign or receive the payment.
- The connector is pinned to the CKB testnet client because the deployment settles `Fibt`.
