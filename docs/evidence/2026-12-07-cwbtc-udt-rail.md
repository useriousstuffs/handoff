# Evidence — 2026-12-07 — cWBTC UDT rail (replaces the blocked RUSD path)

The Stable++ RUSD faucet rejects transfers with contract error 26 (see
`2026-12-04-rusd-blocked.md`). Fiber's own docs recommend **cWBTC** for testnet token
experiments — a UDT with a working faucet. This records that rail end to end, first at the node
level, then through the product.

## Token facts (from `https://faucet-cwbtc.ckb.dev/api/info`)

```json
{
  "symbol": "cWBTC", "decimals": 8, "amount_display": "100 cWBTC",
  "type_script": {
    "codeHash": "0x25c29dc317811a6f6f3985a7a9ebc4838bd388d19d0feeecf0bcd60f6c0975bb",
    "hashType": "type",
    "args": "0x9a1086531ed6dc69e0bd44cef5278e03faf3015b31aff60b08fb87663ce8507100000000"
  },
  "cell_dep": { "outPoint": { "txHash": "0xbf6fb538763efec2a70a6a3dcb7242787087e1030c4e7d86585bc63a9d337f5f", "index": "0x0" }, "depType": "code" }
}
```

## Node configuration

Both nodes whitelist the token (`ckb.udt_whitelist`) with the script, its cell dep and
`auto_accept_amount: 1000000000` (10 cWBTC in base units):

```yaml
    - name: cWBTC
      script: { code_hash: 0x25c29dc3…75bb, hash_type: type, args: 0x9a108653…00000000 }
      cell_deps:
        - cell_dep:
            out_point: { tx_hash: 0xbf6fb538…7f5f, index: 0x0 }
            dep_type: code
      auto_accept_amount: 1000000000
```

After restart `node_info` reports `udt_cfg_infos: RUSD, cWBTC` on both nodes and the three existing
CKB channels stayed `ChannelReady`, so adding the whitelist did not disturb them.

## Funding and channel

| Step | Result |
|---|---|
Faucet claim, escrow `ckt1…gc03ka8` | `confirmed`, tx `0x558220cd3ed389641bf8d175f4077ffc7be7a81dd7bb4b1fb0eb8313e319c360`, 100 cWBTC |
Faucet claim, payer `ckt1…yh2ke` | `confirmed`, tx `0xd4c27ccd41bd8329743e286f58672da3b8f5a8fb5ea859c1406093052122a407`, 100 cWBTC |
`open_channel` from payer, `funding_amount: 20 cWBTC`, `funding_udt_type_script: cWBTC` | `AwaitingTxSignatures` → **`ChannelReady`**, channel `0x4f36bf16acbd10d7fe470d45dc9dd0e105dd23ef4fdd09c2ebf2d8c6f9643804`, local `0x77359400` |

## Node-level lifecycle (FNN RPC only)

```text
new_invoice  amount 0x5f5e100 (1 cWBTC), currency Fibt, udt_type_script cWBTC
send_payment invoice + udt_type_script        -> Created
get_invoice                                   -> Received
settle_invoice preimage                       -> Paid / payment Success

new_invoice  0x2faf080 (0.5 cWBTC)
send_payment                                  -> Created, invoice Received
cancel_invoice                                -> Cancelled / payment Failed
```

## Through the product

`DEMO_ASSET=UDT`, `UDT_SYMBOL=cWBTC`, `UDT_TYPE_SCRIPT=<the script above>`; app on `:3001`, real
FNN mode, escrow channel holding cWBTC.

```text
GET /api/health                      status=ok asset=cWBTC channels=1
npm run seed                         4 listings priced 0.005 / 0.02 / 0.04 / 0.01 (rent 20%)
POST /api/handoffs/:id/orders        AWAITING_PAYMENT, amount 0.01, rail UDT
POST /api/orders/:id/pay             invoice Open, payment Inflight
POST /api/orders/:id/sync            HELD, invoice Received
POST /api/orders/:id/release         RELEASED, invoice Paid, payment Success
escrow channel balance after         local 0x6052340  (= 1.00 settled by the RPC test + 0.01 here)
```

Browser check on the same instance: the landing page reads “Lock **cWBTC** in a Fiber hold
invoice”, “Try 0.04 **cWBTC** live demo”, “Cancel returns 100% of the **cWBTC**”, and the meter copy
says one small **cWBTC** payment per unit — 0 console errors.

## What this changes in the code

| File | Change |
|---|---|
| `lib/env.ts` | `DEMO_ASSET` now accepts `CKB \| UDT \| RUSD`; `RUSD` is normalised to `UDT`. New `UDT_TYPE_SCRIPT` and `UDT_SYMBOL`; `RUSD_TYPE_SCRIPT` kept as a legacy alias. |
| `lib/fiber/index.ts` | `AssetConfig` carries a `rail` (`CKB`/`UDT`) for storage and a `symbol` (`CKB`/`cWBTC`) for display. |
| `lib/domain/orders.ts`, `sessions.ts` | Orders/sessions store the rail, never the ticker; asset guard compares normalised rails so legacy rows still work. |
| `lib/db/store.ts` | Rows written as `RUSD` are normalised to `UDT` on read. |
| `lib/domain/demo-listings.ts`, `scripts/seed.ts` | UDT price table (cWBTC scale) and 8-decimal rent rounding, so a 0.005 sale rents for 0.001 instead of 0.00. |
| `app/api/health`, `design/domain/escrow.ts` | Health returns the display ticker and the UI keeps whatever ticker the server sends. |
| `lib/fiber/rpc.ts` | `state_flags` accepts a string **or** an array: v0.10.1 sends a pipe-joined string, the Fiber docs show an array. |

## Limits

- cWBTC is a **testnet experiment token**, not real BTC. The docs say stablecoin experiments are
  testnet-only.
- Both nodes must whitelist the token, and each channel reserves 185 CKB per side; a 20 cWBTC
  channel needed the extra CKB on the funder.
- `RUSD` remains a config alias only. The Stable++ token itself is still unusable while its faucet
  returns error 26.
