# Evidence — 2026-12-05 — Editing listing terms

A shared listing could not be corrected: a typo in the price meant creating a new link, and a
"both" listing could not be narrowed to rent-only. Added `PATCH /api/handoffs/:id`.

## What can change

Only `mode`, `salePrice` and `rentPrice`. Title, description, photos and meetup stay fixed,
because a link may already be in a buyer's chat and the item being sold must not change
underneath them.

The server refuses (`409`) when the listing is not `OPEN`, when a buyer holds it, or when a
meter is running — each with a plain-language reason. Guards run inside the JSON store's
write lock, so a concurrent order cannot slip between the check and the update.

A sale-price change (or a switch to rent-only) clears `payoutInvoice`: that invoice was
created for the old net amount and `paySeller` would rightly reject it at release.

## API proof (`EDIT=PASS`)

```
{
  "switchToRent": true, "missingPrice": true, "switchToBoth": true,
  "orderCreated": true, "blockedByBuyer": true, "editableAfterCancel": true,
  "meterStarted": true, "blockedByMeter": true,
  "payoutSaved": true, "payoutClearedAfterReprice": true
}
EDIT=PASS
```

Notable cases: switching to RENT removes `price` and keeps `rentPrice`; `PATCH {mode:"SALE"}`
without a price is a `400`; a buyer hold or a running meter blocks edits until the order is
cancelled or the meter is stopped; re-pricing a sale from 5 to 9 cleared the payout invoice
that expected 4.95.

## UI proof (`EDIT_UI=PASS`)

The seller copy of a listing page shows a **Listing terms** panel with the current terms and
an **Edit price or mode** button. Saving updates the heading and the server:

```
{ "panelShown": true, "twoPriceInputs": true, "savedOnServer": true,
  "headingUpdated": true,
  "panelText": "LISTING TERMS\nSell only · 5 CKB\n\nA buyer is currently holding this listing, so the terms are locked until that order finishes or is cancelled.",
  "lockedReason": true, "noEditButton": true }
EDIT_UI=PASS
```

The panel carries `data-testid="listing-terms"` so the check targets it rather than a
same-shaped `<section>` (the first version of the probe was reading the meetup block).

Screenshot: [`edit-listing.png`](../screenshots/edit-listing.png).

## Validation

`npx tsc --noEmit` clean, 74 unit tests pass (11 in the handoff schema suite, +3 for the
update schema), `npm run build` succeeds, 137 doc links 0 broken, `MODES=PASS` and
`EDIT=PASS` both hold.

## Limits

- Editing does not re-open a cancelled or sold listing; that stays final.
- There is no audit trail per field beyond the `handoff.updated` event.
