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

## Rent it page (`/rent`)

The nav gained a real destination rather than a scroll anchor. `/rent` is meter-first:

- hero states the promise and the two CTAs (open a listing to meter, or list something for
  rent);
- a **"Meter maths · live listing"** card reads the first open listing and shows price per
  unit, four units, **platform fee on metered units: 0**, and the escrow-only fee — because
  metered ticks pay the full listing price and the 1% fee applies only when a buyer releases
  an escrow hold;
- **How a meter settles** — authorise units, one payment per unit (one tick in flight),
  stop or hit the cap with nothing to refund;
- **Available to rent** lists open listings with the standard card;
- **What metering does not do** states the limits: no per-minute clock, ticks irreversible,
  a sold listing cannot be metered, and the renter side is a platform node on testnet.

TopBar carries "Rent it" for desktop and mobile, with the active underline; nav spacing was
tightened (`gap-4 lg:gap-7`, `text-[13px] lg:text-[14px]`) so five items still fit at 768 px.

## Browser check for the rent page

```
{
  "navVisible": true, "navigated": true, "headline": true, "howItWorks": true,
  "listings": true, "zeroFeeOnMeter": true, "limitsSection": true, "noOverflow": true,
  "overflowByWidth": { "390": false, "768": false, "1024": false, "1440": false },
  "mobileOverflow": false
}
RENT=PASS
```

The probe clicks the nav link, waits for `/rent`, and asserts the copy. Screenshots:
[`rent-desktop.png`](../screenshots/rent-desktop.png),
[`rent-mobile.png`](../screenshots/rent-mobile.png). The demo database was re-seeded before
capturing so the page features a showcase listing rather than a leftover E2E record.

## Regression

`npx tsc --noEmit` clean, `npx eslint design` clean, `npm run build` succeeds, 67 unit tests
pass, 131 doc links 0 broken.
