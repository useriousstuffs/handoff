# Evidence — 2026-12-05 — Marketing page covers both modes

The landing page still described Handoff as escrow-only, so a visitor could not tell that
metering exists. The handoff page had the meter panel; the marketing page did not mention it.

## What changed in `design/pages/LandingPage.tsx`

- **Hero copy** now states both: escrow for a sale, or rent the same item by the unit.
- **Interactive preview gained a `Meter` tab.** Selecting it shows buyer copy ("authorises
  units … stops at the cap — nothing is prepaid") and seller copy ("units land one by one …
  no deposit and no refund request").
- **New "Two ways to settle" section** between the hero and the live listings: side-by-side
  cards for *Sell it now — escrow with a hold invoice* and *Rent it by the unit — meter with
  invoice-free payments*, three concrete bullets each, vinyl stickers, and a line stating the
  meter is live on every open listing and every unit is a real Fiber payment.
- **Live listings** subtitle now reads "buy it in escrow, rent it by the unit".
- **How it works** gained a note: renting skips the hold and meters the same listing.
- **Why Fiber** micro-payments card explains that metering reuses the same channel economics
  (one unit, one payment, no invoice per tick).

All wording is drawn from what the code does: hold invoice for sales, keysend ticks for
rentals, server-side cap, no deposit, no refund step. Nothing is claimed that is not shipped.

## Browser check

```
{
  "heroMentionsRent": true, "twoModesSection": true, "buyCard": true, "rentCard": true,
  "noDeposit": true, "liveListingsMentionRent": true, "howItWorksNote": true,
  "hasMeterTab": true, "meterCopy": true
}
MARKETING=PASS
```

The `Meter` tab was clicked, and the copy changed to the meter text — the check is on the
rendered DOM, not the source.

## Screenshots

`docs/screenshots/landing-desktop.png` and `landing-mobile.png` were regenerated from this
build; the mobile capture shows the Meter tab wrapping onto its own row and the hero text
still fitting 390 px without horizontal overflow.

## Regression

`npx tsc --noEmit` clean, `npx eslint design` clean, `npm run build` succeeds, 67 unit tests
pass, 131 doc links 0 broken.
