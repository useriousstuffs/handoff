# Evidence — 2026-12-05 — Seller payout

Closes the largest functional gap: funds used to settle into the escrow node's channel
balance and stay there. Now the seller supplies an invoice from their own node and release
pays it.

## Route

`POST /api/handoffs/:id/payout` with `{ payoutInvoice }`. The server calls `parse_invoice`
on the escrow node and rejects with `400` unless:

- `currency` equals the deployment currency (`Fibt`);
- the asset matches — a CKB deployment refuses a UDT invoice and vice versa. A parsed
  `CkbInvoice` has `currency`, optional `amount`, and `data.attrs`; UDT appears as a
  `udt_script` attribute, there is no typed `udt_type_script` to compare;
- the invoice states an amount and it equals `price − sellerFee` exactly.

`paySeller` runs the same checks again immediately before paying, so a fee change between
saving and release cannot mispay.

## Bug found while testing

The first real run released the order but recorded **no** payout hash. `createOrder` did not
copy `handoff.payoutInvoice` onto the order, so an invoice saved *before* the buyer locked
was silently dropped. Fixed by carrying the field at order creation; the `setPayoutInvoice`
path also writes it to an active order.

## Real testnet proof (`npm run e2e:payout`)

```
payout invoice: fibt495000001pk98tzncumjgfw0…
wrong-amount payout: 400 Payout invoice must be exactly 0.495 CKB (the amount minus the seller fee); it says 0.5 CKB.
payout saved on listing: true
release: 200 RELEASED payout hash: 0xa2ec8d2b4b
escrow paid out: Success
escrow delta: 500000  payer delta: -500000  fee: 500000
PAYOUT=PASS
```

Fee conservation is the assertion that matters: after both legs (buyer 0.5 CKB in, seller
0.495 CKB out) the escrow node keeps exactly the 0.005 CKB fee and the seller wallet is down
exactly that fee. The payout payment is a real, separate Fiber payment with its own hash.

Topology note: only two nodes run locally, so the payer node also acts as the seller wallet.
The mechanism and the balances are real; a production deployment would use the seller's own
node.

## Regression after the change

```
npm run e2e:real        REAL APP E2E PASSED   (settle still works with no payout invoice)
npm run e2e:meter       METER=PASS
```

UI check (`PAYOUT_UI=PASS`): the panel appears only in the seller copy of the handoff page,
warns when no invoice is set, disables Save for a too-short value, and is hidden from the
buyer. Screenshot: [`payout-panel.png`](../screenshots/payout-panel.png). The panel sits next
to the receipt (seller copy) so the payout destination is visible beside "Seller receives on
release", not buried under the page.

## Limitations

- Payout is one-way and best-effort: if it fails after release, the order records
  `lastError` and the payout hash so the seller can be paid later; there is no retry API yet.
- The escrow node pays from its own channel balance, so payout liquidity is coupled to that
  node (roadmap item).
