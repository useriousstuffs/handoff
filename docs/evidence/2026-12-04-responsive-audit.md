# Evidence — 2026-12-04 — Responsive + interaction audit

> Full UI sweep of the imported design, run against two servers: the **real-mode**
> app on `:3000` (FNN testnet, CKB) and an isolated **mock** instance on `:3001`
> (`data/ux`, RUSD) so the money paths could be exercised without spending testnet funds.

## Coverage

- **Routes:** `/`, `/sell`, `/matrix`, `/h/[id]` (live, settled), `/h/does-not-exist`
- **Viewports:** 1440×900, 1280×800, 1024×768, 768×1024, 430×932, 390×844, 360×640, 320×568
- **80 page checks** (2 servers × 5 routes × 8 viewports)

```
TOTAL 80  FAIL 0
```

Zero horizontal overflow (`scrollWidth === clientWidth`), zero console errors, zero
failed requests, at every route and width — including 320px.

## Interaction flows — 45 steps, 0 failures

Ran at 1440×900, 768×1024 and 390×844 on the mock instance:

| Step | Assertion |
|---|---|
| landing | H1 renders |
| filters | "In escrow" shows the empty state; "All" restores the Coldcard card |
| hero-stages | 01 Lock → 02 Inspect → 03 Release → Cancel each swap the copy |
| mobile-menu | Menu opens, "Seller desk" navigates to `/sell` (390 only) |
| nav-sell | Primary nav navigates (desktop) |
| seller-validation | Empty submit raises `role="alert"` |
| seller-create | Filled form → "Handoff link ready" → "Preview as buyer" |
| buyer-lock | Primary action creates the hold → "Awaiting 5.00 RUSD lock" |
| buyer-pay | "Pay with demo wallet" → **"Funds secured in escrow."** |
| table-pass | "Table pass" reveals the meetup pass, "Hide pass" collapses it |
| buyer-release | Confirm dialog → "Released to seller." |
| seller-copy | Seller perspective shows "Settlement complete" |
| under-the-hood | Drawer expands with lifecycle proof + payment hash, collapses |
| not-found | Unknown handoff → "Handoff not found" → "Browse live handoffs" → `/` |
| history-back | `/matrix` then browser back returns to the landing page |
| cancel-flow | Second hold → "Cancel and refund" → **"Refunded."** (390 only) |
| matrix | Matrix / System / Storyboard tabs all render |
| console | No console errors or page errors in any run |

## Accessibility

Checked on `/`, `/sell`, `/matrix`:

- every `input/select/textarea` has a label, `aria-label` or `aria-labelledby`
- every `img` has `alt`
- every `button` has an accessible name
- every `role="tab"` sits inside a `role="tablist"` and carries `aria-selected`
- no duplicate `id`s; exactly one `h1` per page

All clean.

## Issues found and fixed

1. **Price preset chips were 22px tall on mobile** — below the WCAG 2.2 AA 24×24
   minimum, and their 4px gap voids the spacing exception. Added `min-h-[24px]`.
   Re-measured at 390/430: `25×24`, `40×24`, `40×24`, `47×24`, overflow 0.
2. **The demo payer was a client-only assumption.** `demoMode` came from
   `localStorage` (default `true`), so a deployment running `DEMO_PAYER=false` still
   offered "Pay with demo wallet", which the API rejects with 403. The store now
   hydrates the flag from `GET /api/fiber/status`.
   Verified on a third instance (`:3002`, `DEMO_PAYER=false`):
   `demoMode=true demoPayer=false`, card reads **"Testnet · External wallet"**, the
   action becomes **"Open in external wallet"**, and clicking opens the QR modal —
   no console errors.
3. Two real-mode defects fixed earlier in the same day are covered by
   [`2026-12-04-real-app-e2e.md`](2026-12-04-real-app-e2e.md): HELD driven by the
   invoice, and settlement polled before saving the receipt.

## Known cosmetic notes (deliberately not changed)

- On 390px the metadata row can wrap so `· TESTNET DEMO` starts a second line. Wrap
  points were kept as designed.
- The receipt ticker reads **RUSD** while the real rail is **CKB testnet** (the
  disclosed RUSD-faucet limitation). Mock mode is RUSD end-to-end.

## Artifacts

Screenshots in [`responsive/`](responsive):

- `desktop-held.png` — 1440×900, funds secured, table pass and release actions
- `mobile-held.png` — 390×844, same state stacked
- `mobile-refunded.png` — 390×844, cancel/refund path
- `mobile-sell.png` — 390×844, seller form with 24px preset chips
- `mobile-external-wallet.png` — 390×844, `DEMO_PAYER=false` deployment

Raw runs: `.ux-evidence/handoff-imported-20261203-200423/audit-layout.json`,
`audit-flows.json`, `audit-a11y.json`.

## Reproduce

```powershell
# mock instance used for the money paths
$env:DATA_DIR='./data/ux'; $env:DEMO_MODE='true'; $env:DEMO_PAYER='true'; $env:DEMO_ASSET='RUSD'
$env:FIBER_RPC_URL='http://127.0.0.1:18227'; $env:PAYER_RPC_URL='http://127.0.0.1:18228'
npm run seed; npx next start -p 3001

node .ux-evidence/handoff-imported-20261203-200423/audit-layout.js
node .ux-evidence/handoff-imported-20261203-200423/audit-flows.js
node .ux-evidence/handoff-imported-20261203-200423/audit-a11y.js
```


## Follow-up — header anchors (2026-12-04)

**Symptom:** "How it works" and "Why Fiber" in the header did nothing when clicked.

**Cause 1:** `TopBar.handleLink` stripped `#section-` from `#section-how-it-works`, leaving
`how-it-works`, then called `getElementById("how-it-works")` — but the landing page renders
`id="section-how-it-works"`. The lookup was always `null`, so `scrollIntoView` never ran.

**Cause 2 (mobile):** even after the id fix, the scroll fired while the hamburger menu was still
open, so the offset was computed before the menu-close reflow and landed in the wrong place.

**Fix (`design/components/TopBar.tsx`):**

- strip only `#`, so the id keeps its `section-` prefix;
- offset the scroll by 72px so the heading clears the sticky 56px header;
- retry for up to ~1s while the target mounts (needed when clicking from `/sell`, which navigates
  to `/` first);
- scroll after two `requestAnimationFrame`s so the menu-close reflow has happened.

**Verified:**

```
1440x900  How it works  scrollY 1838  top  72   OK
          Why Fiber     scrollY 1889  top 373   OK (clamped at max scroll — section is last)
768x1024  How it works  scrollY 3598  top  72   OK
          Why Fiber     scrollY 3697  top 399   OK (clamped)
390x844   How it works  scrollY 5684  top  72   OK
          Why Fiber     scrollY 6411  top  72   OK
from /sell → How it works: navigates to / and scrolls to top 72   OK
console errors: none
```

`Why Fiber` cannot reach 72px on desktop because it sits 2262px down a 2789px document with a
900px viewport; the browser clamps at `max scroll = 1889`, leaving the section visible. That is
correct behaviour, not a failure.

**Regression coverage:** `audit-flows.js` gained a `header-anchors` step that clicks both links on
every viewport (desktop nav and the mobile menu) and asserts the section lands in view. Full suite:
**48/48 steps, 0 failures**.


## Extended sweep — 16 widths (2026-12-04)

Re-ran the layout audit on the current build with more breakpoints and a long-content fixture.

- Widths: 320, 360, 375, 390, 414, 430, 480, 600, 768, 834, 1024, 1180, 1280, 1440, 1680, 1920
- Routes: `/`, `/sell`, `/matrix`, `/h/:id`, `/h/does-not-exist`, plus an edge-case listing with a
  120-character title (one 96-character unbroken token), a 600-character description and a
  140-character location
- **96 page checks**

Result:

```
page-level overflow     0 pages
tap targets < 24x24     0 controls
console errors          0 pages
```

Two issues found and fixed:

1. **Long unbroken titles clipped in the card image fallback.** The fallback label used
   `line-clamp-2` without word breaking, so a single long token was cut instead of wrapped
   (`scrollWidth 737` vs `clientWidth 200`). Added `break-words`; measured again at
   320/390/430/768/1440/1920: `horizontalOverflow 0` at every width.
2. **The state-matrix table could not be scrolled with the keyboard.** The table sits in an
   `overflow-x-auto` container (by design, `min-w-[820px]`), but the region was not focusable.
   Added `role="region"`, an `aria-label` and `tabIndex={0}` with a visible focus ring. Verified:
   `tabIndex 0`, `role region`, scrolls at 320–768, page overflow 0.

Post-fix verification also covered the seller success panel, which shows a long share URL:

```
320 / 390 / 430      page overflow 0
768 / 1440 / 1920    page overflow 0
flow suite           52 steps, 0 failures
```

The share-URL field still truncates with an ellipsis inside its own row (the copy button remains),
which is the intended behaviour for a single-line copy field.
