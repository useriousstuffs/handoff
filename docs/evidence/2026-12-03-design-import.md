# Evidence — 2026-12-03 — Imported design frontend

## Source recovery

The uploaded `handoff.zip` was corrupted by UTF-8 byte replacement (`EF BF BD` in the
ZIP local headers and central directory). `Expand-Archive` and `tar` rejected it.
The stored text entries were carved and cleaned; the Vite/React source was recovered.
The four product JPGs and `src/main.tsx` were unrecoverable.

Imported source is under `handoff/design/`. See
[`handoff/DESIGN-IMPORT.md`](../../handoff/DESIGN-IMPORT.md) for the exact integration
notes.

## What was verified

Playwright, production build (`next start`), desktop 1440×900 and mobile 390×844.

| Check | Result |
|---|---|
| Landing: putty background, Bricolage 68px/800, TESTNET disclosure, hero, tabs, filters, 4 cards | pass |
| Landing tabs: Lock/Inspect/Release/Cancel copy changes; filters All/Open/In escrow/Settled | pass |
| Seller desk: form renders, validation messages, create handoff, success panel, preview | pass |
| Buyer: lock → invoice → pay demo → **Funds secured** → Table pass → proof drawer (`Received`/`Inflight`) | pass |
| Mobile `/`, `/sell`, `/h/h-coldcard-5`: `scrollWidth == clientWidth == 390`, no overflow | pass |
| Mobile `/matrix`: wide table is inside `overflow-x-auto`; page itself does not overflow | pass |

Product images: the four original JPGs could not be recovered, so clean Wikimedia
Commons equivalents were composed to 1600×1200 at the exact design filenames. All four
load in the browser (`naturalWidth=1600`, zero 404s). They are demo approximations;
credits and licenses are in `handoff/public/src/assets/images/ATTRIBUTION.md`.

## Screenshots

[Landing desktop](design-import/landing-desktop.png) ·
[Seller desk](design-import/seller-desk.png) ·
[Buyer funds secured](design-import/buyer-funds-secured.png) ·
[State matrix](design-import/state-matrix.png) ·
[Landing mobile](design-import/landing-mobile.png) ·
[Seller mobile](design-import/seller-mobile.png) ·
[Buyer mobile](design-import/buyer-mobile.png)

## Scope note

The design was imported as-is. Its store has since been wired to the Fiber API through
`design/state/api.ts`; see
[`2026-12-03-design-api-integration.md`](2026-12-03-design-api-integration.md). The
components, CSS, copy, and state presentations remain untouched.
