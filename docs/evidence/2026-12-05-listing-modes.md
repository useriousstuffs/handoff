# Evidence — 2026-12-05 — Listing modes (sell / rent / both)

A listing used one `price` for both flows: the same number was the escrow price and the
per-unit meter tick. Sellers could not say "this is for sale only", and a renter could meter
an item that was not for rent. Now the seller picks the mode and, when renting, a separate
per-unit rate.

## Model

- `Handoff.mode: 'SALE' | 'RENT' | 'BOTH'`, `price` (sale) and `rentPrice` (per unit).
- `createHandoffSchema` requires `salePrice` for SALE/BOTH and `rentPrice` for RENT/BOTH, and
  drops the price that does not apply.
- Every flow checks the mode before doing anything:
  - `createOrder` → `409` on a rent-only listing ("for rent only");
  - `startSession` → `409` on a sale-only listing ("for sale only");
  - `setPayoutInvoice` → `409` on a rent-only listing (no escrow payout).
- Meter ticks use `rentPrice`, so a rental can be cheaper than the sale price without
  inventing a second listing.

Legacy rows without `mode` read as `BOTH`, so existing data keeps working.

## API proof (`MODES=PASS`)

```
{
  "saleCreated": true, "saleOrder": true, "saleMeterRefused": true,
  "rentCreated": true, "rentOrderRefused": true, "rentMeter": true,
  "bothPrices": true, "bothMeter": true
}
MODES=PASS
```

`rentMeter` also asserts the meter amount equals the rental price (`0.5`), not the sale
price (`5`) — the two prices are genuinely independent.

## UI proof (`UI_MODES=PASS`)

```
{
  "bothVisible": true, "rentOnlyForm": true, "saleOnlyForm": true,
  "rentPageNoEscrow": true, "rentPageNote": true, "rentPageMeter": true,
  "salePageEscrow": true, "salePageNoMeter": true,
  "indexHasRentOnly": true, "indexExcludesSaleOnly": true
}
UI_MODES=PASS
```

- The seller form switches which price inputs exist when the mode changes, and screenshots
  the selector (`docs/screenshots/seller-mode.png`).
- A rent-only listing page shows the meter and a "Rent-only listing" note, with no escrow
  receipt (`ESCROW SUM` absent).
- A sale-only page shows the escrow receipt and no meter panel.
- `/rent` lists the rent-only listing and excludes the sale-only one.

## Schema tests

`tests/handoff-schema.test.ts` gained a "listing mode prices" block: SALE without a sale
price fails, RENT without a per-unit price fails, BOTH needs both, and the applicable
combinations parse. 8 schema tests pass.

## Demo data

`npm run seed` now creates BOTH listings with a separate rental price:

```
Coldcard Q (sale 0.5, rent 0.10/unit CKB)
RTX 4090 (sale 1.25, rent 0.25/unit CKB)
Leica M10-R (sale 3.4, rent 0.68/unit CKB)
iPhone 16 Pro (sale 0.82, rent 0.16/unit CKB)
```

## Regression

`npx tsc --noEmit` clean, 70 unit tests pass (8 schema + 62 others), `npm run build`
succeeds, `METER=PASS` and `RENT=PASS` still hold, 137 doc links 0 broken.
