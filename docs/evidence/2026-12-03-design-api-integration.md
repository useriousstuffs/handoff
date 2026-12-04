# Evidence — 2026-12-03 — Design + Fiber API integration

## Environment

- Next.js dev server on `http://localhost:3000`
- Mock Fiber node: escrow `18227`, payer `18228` (`npm run mock:fiber`)
- Backend seeded with the design’s four listings (`npm run seed`)
- Design components/CSS/copy unchanged; store actions replaced with API calls

## Verified flows

| Flow | Result |
|---|---|
| Landing | API-loaded 4 listings, titles match the design, all 5 displayed images `naturalWidth=1600` |
| Seller create | `POST /api/handoffs` succeeds; success panel; API list count 5; new item present |
| Lock | `POST /api/handoffs/:id/orders` creates a real mock Fiber hold invoice |
| Pay | `POST /api/orders/:id/pay`; UI **Funds secured**; proof drawer `Received` / `Inflight` |
| Release | UI confirmation **Yes, release funds now**; API handoff `SOLD`, order `RELEASED`, invoice `Paid`, payment `Success` |
| Cancel | `POST /api/orders/:id/cancel`; API handoff `OPEN`, order `CANCELLED`, invoice `Cancelled`, payment `Failed` |

Selected API states observed:

```
Coldcard: handoff=SOLD   order=RELEASED invoice=Paid      payment=Success
RTX:      handoff=OPEN   order=CANCELLED invoice=Cancelled payment=Failed
Seller:   POST /api/handoffs 200; API count 5
```

## Screenshots

[Landing with API data](design-api/landing.png) ·
[Seller create success](design-api/seller-created.png) ·
[Funds secured](design-api/coldcard-held.png) ·
[Release confirmation](design-api/coldcard-released.png) ·
[Cancelled / refunded](design-api/rtx-cancelled.png)

## Notes

- The `/matrix` page’s manual state overrides and error-scenario controls remain local
  design tools; they do not mutate Fiber.
- Mock Fiber is required for actions. Real FNN v0.10.1 testnet is the next step.
