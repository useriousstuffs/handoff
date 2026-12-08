# Screenshots

Captured from the local build at 1440 px (desktop) and 390 px (mobile). The hosted demo at
<https://handoff-3.vercel.app> renders the same UI.

Every shot uses `DEMO_ASSET=CKB`, so amounts read in CKB. Sold, cancelled and error states were
captured in mock mode; the meter shots come from the real FNN testnet rail.

| Screen | Desktop | Mobile |
|---|---|---|
| Landing | [landing-desktop](landing-desktop.png) | [landing-mobile](landing-mobile.png) |
| Rent it (`/rent`) | [rent-desktop](rent-desktop.png) | [rent-mobile](rent-mobile.png) |
| Seller desk | [seller-desk-desktop](seller-desk-desktop.png) | [seller-desk-mobile](seller-desk-mobile.png) |
| Listing mode selector | [seller-mode](seller-mode.png) | — |
| Checkout | [funds-secured-desktop](funds-secured-desktop.png) | [checkout-mobile](checkout-mobile.png) |
| Funds secured | — | [funds-secured-mobile](funds-secured-mobile.png) |
| Seller payout (seller copy) | [payout-panel](payout-panel.png) | — |
| Edit terms (`PATCH`) | [edit-listing](edit-listing.png) | — |
| Meter running | [meter-running](meter-running.png) | — |
| Meter stopped | [meter-stopped](meter-stopped.png) | — |
| Meter survives a reload | [meter-reload](meter-reload.png) | — |
| Released | — | [released-mobile](released-mobile.png) |
| Refunded | — | [refunded-mobile](refunded-mobile.png) |
| State matrix | [state-matrix-desktop](state-matrix-desktop.png) | — |
| Error: listing conflict | [error-listing-conflict](error-listing-conflict.png) | — |
| Error: rail offline | [error-rail-offline](error-rail-offline.png) | — |
| Encoding fix (seller desk) | [encoding-seller](encoding-seller.png) | — |

## Key screens

Landing — the two modes, side by side:

![Landing page](landing-desktop.png)

Checkout — funds locked, not captured:

![Checkout](funds-secured-desktop.png)

Listing mode — sell only, rent only, or both:

![Listing mode selector](seller-mode.png)

Meter running — per-unit keysend, capped:

![Meter running](meter-running.png)

State matrix — every listing state and the transitions the API allows:

![State matrix](state-matrix-desktop.png)

Error states name the failing part instead of blaming Fiber for everything:

![Listing conflict](error-listing-conflict.png)

![Rail offline](error-rail-offline.png)
