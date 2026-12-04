# Evidence — 2026-12-04 — Fiber/CKB code review

> Goal: no guessed protocol behaviour. Every Fiber-facing assumption was checked against the
> **v0.10.1 source** (cloned at `crates/fiber-json-types`, `crates/fiber-lib`,
> `crates/fiber-types`) and the published docs, then the code was fixed where it disagreed.

## Sources used

- Fiber source, tag `v0.10.1`: `crates/fiber-lib/src/rpc/invoice.rs`,
  `crates/fiber-lib/src/rpc/payment.rs`, `crates/fiber-lib/src/rpc/channel.rs`,
  `crates/fiber-lib/src/ckb/contracts.rs`, `crates/fiber-json-types/src/{invoice,payment,channel}.rs`,
  `crates/fiber-types/src/invoice.rs`.
- Fiber docs: [Module Invoice](https://www.fiber.world/docs/api-reference/payments/invoice),
  [Module Payment](https://www.fiber.world/docs/api-reference/payments/payment).
- CKB docs: [CKB Networks](https://docs.nervos.org/docs/getting-started/ckb-networks),
  [Cell Model](https://docs.nervos.org/docs/ckb-fundamentals/cell-model).

## Facts verified (and what changed)

| Assumption | Verified fact | Source | Code |
|---|---|---|---|
| Invoice currency | Currency is the **network** (`Fibb`/`Fibt`/`Fibd`), derived from genesis hash; unknown genesis = dev | `fiber-json-types/src/invoice.rs:12-20`, `fiber-lib/src/ckb/contracts.rs:176-185` | **was hardcoded `"Fibt"`** → now `getInvoiceCurrency()` reads `node_info.chain_hash` |
| `expiry` unit | **seconds** | docs + `fiber-types/src/invoice.rs:569` | `900` — correct, now commented |
| `final_expiry_delta` unit | **milliseconds**; 0.10.1 accepts **9,600,000 ms – 14 days** | docs (`Module Invoice`) | `86,400,000` (24 h) — in range |
| Hold invoice trigger | `payment_hash` set and `payment_preimage` absent | `invoice.rs:130-133` | already correct |
| `cancel_invoice` states | Allowed in `Open`, **`Received`**, `Expired`; rejects held TLCs | docs (`Module Invoice`); the source doc comment ("only Open") is stale | already correct — real testnet confirmed |
| `settle_invoice` result | `{}` | docs + `invoice.rs:196` | client ignores result — correct |
| `send_payment.timeout` | **seconds** | `payment.rs:198` | **was omitted** → now explicit (`PAYMENT_TIMEOUT_SECONDS`, default 90) |
| `send_payment.max_fee_amount` | shannons / UDT base units; default policy is `max_fee_rate` 5 per thousand | `payment.rs:203-212` | **was omitted** → now 1 % cap (`PAYER_MAX_FEE_BPS`) |
| Receiver payment session | Merchant node has no sender session | observed on real FNN; now modelled by the mock | already handled, mapping hardened |
| Channel balances | Denominated in the channel's asset | `list_channels` result | **was formatted for every channel** → now only channels funding `DEMO_ASSET`, plus `otherAssetChannels` |
| CKB decimals | 1 CKB = 100,000,000 shannons | on-chain: 500 CKB channel = `0xba43b7400` = 50,000,000,000 | correct, now documented |
| RUSD decimals | 8 | Stable++ faucet cell: 55,206,000,000,000 = 552,060.00000000 RUSD | correct, now documented |

## Defects fixed

1. **`expireOrder` could strand money.** It wrote `EXPIRED` locally without touching the node, so a
   buyer could still pay an invoice whose order was dead. Now it reads the invoice, cancels it
   when payable, and only marks `EXPIRED` if the node reports `Expired`/`Cancelled`. If the
   invoice is `Received`/`Paid` (race with a payment) it returns `refreshOrder` → `HELD`.
2. **Currency was guessed.** Hardcoded `"Fibt"` would produce wrong invoices on mainnet or devnet.
   Now derived from `node_info.chain_hash` with `currencyForChainHash`, mirroring FNN's own rule.
3. **Error mapping swallowed real failures.** `includes("failed")` mapped
   `TransactionFailedToVerify` to `PAYMENT_FAILED`, and `Payment session not found` to
   `FIBER_RPC_ERROR`. Rewritten with ordered, specific matches plus `isPaymentSessionMissing()` /
   `isInvoiceMissing()` helpers.
4. **Payments relied on node defaults.** No `timeout`, no `max_fee_amount`. Both are now explicit and
   configurable.
5. **Mock disagreed with FNN.** The mock returned the sender's payment session from the merchant
   node, so the real receiver-side behaviour was never exercised locally. Payment sessions are now
   per-node, and the mock emits the real `Payment session not found: Hash256(…)` message.
6. **`HELD` ignored `Paid`.** A settlement retry could leave a captured invoice in
   `AWAITING_PAYMENT`. `Paid` now also transitions to `HELD`.
7. **Status mixed assets.** `GET /api/fiber/status` formatted every channel with the demo asset's
   decimals. It now filters to channels funding the configured asset.

## Proof

- `npx tsc --noEmit` — clean
- `npx vitest run` — **35/35** (new `tests/chain.test.ts`, `tests/errors.test.ts`, extra state-machine case)
- `npm run verify` — mock E2E: release / cancel / expiry paths pass with per-node sessions
  (the `get_payment` warnings on stderr are the expected receiver "session not found" probes)
- `npm run e2e:real` — real FNN testnet, chain-derived `Fibt` invoice:

```json
{
  "paymentHash": "0x01fc12ca8fb995ca6c7c305b58fcc85615b5b013bfea99cb634066ac552ef9b3",
  "orderStatus": "RELEASED",
  "heldInvoice": "Received",
  "heldPayment": "Inflight",
  "releasedInvoice": "Paid",
  "releasedPayment": "Success",
  "amount": "0.5 CKB",
  "fee": "0.005 CKB"
}
```

## Still open (documented, not guessed)

- The imported UI maps every non-liquidity error to `RAIL_OFFLINE`; a state conflict therefore shows
  the rail-offline recovery screen until the next refresh. Functional, but the copy is imprecise.
- `paySeller` is unreachable: no API sets `payoutInvoice`. Kept but marked as roadmap.
- `cancel_invoice`'s **source doc comment** says "only when Open"; the docs and real testnet say
  `Received` is allowed. We follow observed behaviour and the docs.


## Follow-up — preimage exposure fixed (2026-12-04)

While auditing the documentation against the implementation, the documented invariant
"the preimage never leaves the server" turned out to be false: `POST /api/handoffs/:id/orders` and
`GET /api/orders/:id` returned the order record verbatim, including `preimage`. Verified with a live
request against the running app (the field was present in both responses).

Impact: the preimage is the release secret. A merchant or any party reading the API could settle the
hold invoice without the buyer releasing, which breaks the product's core guarantee.

Fix:

- `handoff/lib/domain/order-view.ts` — `toPublicOrder()` removes `preimage` from the record.
- Applied in every route that returns an order: create, get, pay, sync, release, cancel, and the
  handoff detail view.
- Settlement still reads the preimage from the stored order inside `releaseOrder`.

Verification after the fix:

```
POST /api/handoffs/:id/orders  no preimage in the response
GET  /api/orders/:id           no preimage in the response
POST /api/orders/:id/cancel    no preimage in the response
tests/order-view.test.ts       3 tests (removal, preserved fields, source not mutated)
```

The documentation was not softened to match the bug; the code was fixed to match the invariant.
