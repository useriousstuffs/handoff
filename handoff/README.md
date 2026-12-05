# Handoff

**Escrow for in-person resale. Inspect first. Pay safe.**

This app now runs the **imported “Tactile Die-Cut Studio Grey” frontend**: a matte
`#D4D4D4` gallery canvas, white die-cut surfaces, Plus Jakarta Sans + Barlow Condensed +
JetBrains Mono, vinyl-sticker seals, and square product plates — while keeping the
original four products, their images and the product wording (buyer/seller carbon
copies, table pass, escrow sum, waybill, proof receipt).

> **Status:** design frontend + Fiber API wired. The mock Fiber testnet loop is verified:
> seller create, lock → pay → funds secured → release, and cancel/refund. The design’s
> visual system is unchanged; only the store actions, seller submit and path routing
> were adapted.

---

## Run

```bash
npm install

# terminal 1 — Fiber JSON-RPC mock (escrow 18227, payer 18228)
npm run mock:fiber

# terminal 2
npm run seed
npm run dev
```

Open `http://localhost:3000`.

The design now loads handoffs from the Fiber API and persists a cache in
`localStorage` under `handoff_escrow_state_v1`. Mock Fiber is required for
lock/pay/release/cancel. If the API is unreachable, the UI keeps a local snapshot
but actions surface the design’s rail-error states.

Production:

```bash
npm run build
npm run start
```

Routes:

- `/` — landing, live handoffs, filters, two-party state explorer
- `/sell` — seller desk, create a handoff, share link, existing handoffs
- `/h/[id]` — buyer/seller escrow waybill, lock → pay → funds secured → release/cancel,
  table pass, proof drawer
- `/matrix` — state matrix and design specs

---

## Store → Fiber API

- The design’s store (`design/state/HandoffStore.tsx`) keeps the same context API and
  now calls the Fiber backend through `design/state/api.ts`:
  `GET/POST /api/handoffs`, order create, demo pay, sync, release, and cancel.
- The backend (`app/api/*`, `lib/domain/*`, `lib/fiber/*`, `scripts/mock-fiber.ts`)
  creates real hold invoices and settles/cancels them on the mock Fiber node.
- **Meter mode** adds `/api/sessions` (`POST` start, `GET ?handoffId=` list),
  `/api/sessions/:id/tick` and `/api/sessions/:id/stop`. Each tick is a real
  invoice-free `send_payment` (`keysend: true`) of the listing price to the merchant
  node. One meter may run per listing, and a meter idle for 30 minutes is closed so a
  crashed client cannot block the listing.
- **Seller payout** is `POST /api/handoffs/:id/payout`. The seller pastes a Fiber invoice
  for the exact net amount; the server parses it with `parse_invoice`, checks currency,
  CKB-vs-UDT and the amount, stores it on the listing, and release pays it from the escrow
  node after settling the buyer's hold.
- The `/matrix` page’s state overrides and error-scenario controls remain local-only
  design tools; they do not mutate Fiber.
- The imported components, CSS, copy, layout, and state presentations are unchanged.

---

## Verification

- `npm run build` — passes; `/`, `/sell`, `/matrix` static, `/h/[id]` dynamic.
- `npm run lint` — passes with scoped rules for the imported design anchors/images.
- Playwright checks: landing tabs/filters, seller create/validation, buyer
  lock → pay → funds secured → table pass → proof drawer, mobile 390px on all routes.
- Fiber API checks: seller create returns a backend handoff; lock creates a hold invoice;
  pay reaches HELD (`Received` / `Inflight`); release reaches `SOLD` (`Paid` / `Success`);
  cancel returns `OPEN` (`Cancelled` / `Failed`).
- Evidence and screenshots: [`../docs/evidence/2026-12-03-design-import.md`](../docs/evidence/2026-12-03-design-import.md)
  and [`../docs/evidence/2026-12-03-design-api-integration.md`](../docs/evidence/2026-12-03-design-api-integration.md).

---

## Real mode (the product settles on testnet)

The app itself — not a script — can complete the whole escrow cycle on a real Fiber
node. `DEMO_MODE=false` points it at FNN; `DEMO_PAYER=true` keeps the in-app pay button,
which then sends a real testnet payment.

```powershell
npm run seed           # asset-aware prices (CKB 0.5/1.25/3.4/0.82, RUSD 5/1250/3400/820)
npm run serve:real     # app on :3000 -> escrow 8227 / payer 8237, asset CKB
npm run e2e:real       # create -> pay -> HELD -> release, asserts Paid / Success
npm run e2e:real:cancel # create -> pay -> HELD -> cancel, asserts Cancelled / Failed
```

Verified result, real payment hash `0x810d363b…`:

```
orderStatus      RELEASED
heldInvoice      Received     heldPayment   Inflight
releasedInvoice  Paid         releasedPayment Success
```

Evidence: [`../docs/evidence/2026-12-04-real-app-e2e.md`](../docs/evidence/2026-12-04-real-app-e2e.md).

Real-mode gotchas worth knowing:

- **Use a public channel.** A private channel routes while both nodes are up, but after
  a restart its graph edge is gone and payments fail with
  `max outbound liquidity 0`. Announce the channel.
- Reconnect the peer (`connect_peer`) before `open_channel` if RPC says
  "waiting for peer to send Init message".
- The merchant node has no sender-side payment session; treat
  `invoiceStatus === "Received"` as "funds locked".

## Real testnet verification (CKB)

A real **FNN v0.10.1** testnet run is documented in
[`../docs/evidence/2026-12-04-real-testnet.md`](../docs/evidence/2026-12-04-real-testnet.md):

- two funded testnet nodes, 500 CKB private channel `ChannelReady`
- hold invoice: `Received` → settle → `Paid`, payment `Inflight` → `Success`
- second hold: `Received` → cancel → `Cancelled`, payment `Inflight` → `Failed`
- channel balances moved 395 → 5 CKB on settle

This proof used **CKB (`Fibt`)**, the demo rail. The CKB faucet was used while the Stable++ RUSD
faucet is fixed (ADR-015). For context, the RUSD faucet is currently broken for our payer address:
the account holds 552,060 RUSD, the key/script/dep match, but every claim (20/10/5/1 RUSD, even
self-transfer) fails the RUSD contract's error 26.
Details: [`../docs/evidence/2026-12-04-rusd-blocked.md`](../docs/evidence/2026-12-04-rusd-blocked.md).

Once the payer address receives ≥5 RUSD, run:

```bash
npm run smoke:rusd
```

or `node scripts/rusd-smoke.mjs`. It opens a 10 RUSD channel, creates/pays a 5 RUSD hold
invoice, and settles it. The UI demo currently uses the mock-RUSD backend.

## Product images

The four JPGs in the uploaded zip were corrupted at the binary level. Clean equivalents
were sourced from Wikimedia Commons and composed to 1600×1200 at the exact design
filenames:

- RTX 4090 Founders Edition — ZMASLO, CC BY 3.0
- Coinkite Coldcard hardware wallet — Gareth Halfacree, CC BY-SA 2.0
- Leica M10 — Decltype, CC BY-SA 4.0
- iPhone 16 Pro Max Desert Titanium (desaturated toward Natural Titanium) — Padgriffin, CC BY 4.0

Full source links and change notes: [`public/src/assets/images/ATTRIBUTION.md`](public/src/assets/images/ATTRIBUTION.md).
These are demo approximations, not the original product photos. Replace any file with the
same filename to swap in a better shot; no code change is required.

---

## Docs

- [`../docs/REFERENCE.md`](../docs/REFERENCE.md) — engineering reference
- [`../docs/04-FIBER.md`](../docs/04-FIBER.md) — Fiber v0.10.1 RPC reference
- [`../docs/08-RUNBOOK.md`](../docs/08-RUNBOOK.md) — mock/real testnet backend
- [`DESIGN-IMPORT.md`](DESIGN-IMPORT.md) — exactly what was imported and what was adapted
