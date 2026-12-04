# Evidence — 2026-12-04 — “Tactile Die-Cut Studio Grey” redesign

> New frontend zip imported as-is. Kept: the four products, their images, the product
> wording, the Fiber API wiring, and every fix from the earlier reviews.

## What the new design changes

- Canvas `#D4D4D4` (Studio Grey), white die-cut surfaces, orange `#E04E00` accent.
- Fonts: **Plus Jakarta Sans** (display/sans), **Barlow Condensed** (condensed labels),
  **JetBrains Mono** (numbers).
- New `StickerArt` component: monumental HANDOFF wordmark + vinyl stickers.
- Layout rework: wordmark hero, state preview card, square product plates, white proof cards.
- Removed the old `security-hatch-*` bands and putty paper textures.

## What was preserved (per instruction)

| Item | Status |
|---|---|
| Products | Coldcard Q (5), RTX 4090 (1250), Leica M10-R (3400), iPhone 16 Pro (820) — unchanged |
| Product images | same four files, `public/src/assets/images/*`, HTTP 200, `naturalWidth > 0` on all four pages |
| Wording | restored where the redesign had renamed or rephrased: **Buyer copy / Seller copy**, **Table pass** + **SHOW TO SELLER AT MEETUP**, **Escrow sum**, **Inspection sign-off**, **· Carbon-copy proof receipt**, **Live buyer waybill preview**, “Share the **waybill** link…”, hero paragraph (“Escrow for in-person resale … take the money back.”), footer testnet paragraph (“…modeled on testnet; the demo wallet and notifications are simulated.”), **State matrix & specs**, proof-bar captions (“Seller fee, deducted on release”, “Hold settlement finality”, “Chargebacks or support tickets”), **Locked ≠ Sent · Carbon-copy state check** |
| App behaviour | API-backed store, demo-payer hydration, chain-derived invoice currency, merchant-side HELD, refund path |

## Adaptations required (AI Studio → Next.js)

1. Hash routing (`href="#/sell"`, `/#/h/:id`) → path routing (`/sell`, `/h/:id`).
2. `createHandoff` is API-backed and async in this app → seller submit now awaits, shows
   `Creating handoff…`, and surfaces failures in a `role="alert"` block.
3. Header section links re-applied: strip only `#`, 88px sticky-header offset, retry while
   the section mounts, scroll after two animation frames (the new zip still had the old bug).
4. `app/globals.css` ← new `index.css`; `app/layout.tsx` fonts/body; shell + loading canvas.

## Verification

```
npm run check      typecheck + lint + 35/35 tests          PASS
next build                                                PASS
audit-flows.js     48/48 steps, 0 failures, console clean  PASS   (1440 / 768 / 390)
audit-layout.js    40/40 checks, 0 overflow, 0 errors      PASS   (5 routes × 8 widths)
studio probe       8 route×width screenshots, 0 overflow    PASS
all four products  images load, titles/prices unchanged     PASS
```

Screenshots: `studio-landing-1440.png`, `studio-checkout-390.png`,
`studio-product-*.png` in `.ux-evidence/handoff-imported-20261203-200423/`.

## Polish pass — contrast, focus, targets (2026-12-04)

Measured the rendered colour pairs (WCAG 2.1 formula, effective background composited up the
DOM) on both servers × 4 routes × 1440/390. **Before: 18 unique text styles below AA.**

| Element | Before | After | Fix |
|---|---|---|---|
| White text on the action orange | **3.99** | **5.9** | `#E04E00` → `#B23C00` on fills (CTAs, primary actions, stickers) |
| Orange text on white | **3.99** | **4.96** | `#E04E00`/`#C74300` → `#9E3300` |
| Orange kicker on `#D4D4D4` canvas ("TESTNET DEMO", page kickers) | **3.35** | **4.84** | same → `#9E3300` |
| Footer text on `#828282` drawer | **3.05–3.84** | **5.95–7.2** | drawer `#828282` → `#575757` |
| Sticker "Inspect First" | 3.99 | 6.0 | `StickerArt` orange fill → `#B23C00` |
| Focus outline colour | 2.69 vs canvas | 4.8 | `outline-[#E04E00]` → `outline-[#9E3300]` |

After the pass, the same 16 page checks report **0 failing text styles**; the only skipped nodes
are text drawn over photographs (product plates), which have their own dark scrims.

Also fixed in this pass:

- **"Inspect all 9 recovery states"** link was 20px tall → now ≥24px (last sub-24px target; the
  sweep reports **0 targets under 24px**).
- **Focus visibility:** 22 keyboard tab stops on the landing page, **0 without a visible ring**.
- **Favicon:** `app/icon.svg` (the design's die-cut mark) → `/icon.svg` 200; `/favicon.ico` 200.
- **Theme colour:** `<meta name="theme-color" content="#D4D4D4">` so mobile browser chrome matches
  the Studio Grey canvas.
- **State matrix colour spec** updated to the accessible values (`Signal Orange #B23C00`,
  `Drawer Slate #575757`) so the documented palette matches what ships.

Verification after the pass:

```
contrast audit     0 failing styles   (mock + real, /, /sell, /matrix, /h/:id, 1440 + 390)
focus audit        22 stops, 0 without ring
target audit       0 controls under 24 × 24
npm run check      typecheck + lint + 35/35 tests
next build         clean
audit-flows.js     48/48, 0 failures, console clean
audit-layout.js    40/40, 0 overflow, 0 errors
```

Screenshots refreshed: `studio-landing-1440.png`, `studio-sell-1440.png`,
`studio-checkout-390.png`, `studio-matrix-1440.png`.

## Notes

- The uploaded zip in the session attachment store was UTF-8 corrupted; the intact copy
  from `~/Downloads/handoff (1).zip` was used instead.
- The darker action orange is the lightest shade that clears AA with white text; the design's
  `#E04E00` is retained only in the logo mark, which needs no text contrast.
- New marketing sections that have no older equivalent (e.g. the sticker feature cards)
  keep the redesign’s copy; shared product UI keeps the original wording.
