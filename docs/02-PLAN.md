# 02 — Implementation Plan

> **Superseded (2026-12-04):** this plan was written from product intent, before the protocol
> validation pass. The authoritative plan is
> [`IMPLEMENTATION-PLAN.md`](IMPLEMENTATION-PLAN.md); every technical statement there carries a doc
> citation. Known inaccuracies kept here for history: the `HELD` rule (see ADR-012), acceptance
> criterion M4 (RUSD plus payout), the "settle" wording (settlement is off-chain), and the wallet
> roadmap (see §6 of the new plan).

## Architecture

```
Seller dashboard (Next.js)
        |
        v
Next.js API routes -> domain services -> repository (JSON store)
        |                                   |
        v                                   v
Fiber RPC client (server-only)          data/db.json
        |
        v
FNN v0.10.1 (escrow/merchant node) <-> public relay (bottle)
        ^
        |  hold invoice payment
Payer node (demo wallet) / real buyer wallet
        |
        v
Seller payout invoice (optional)
```

---

## Stack decisions

- Next.js (App Router) + TypeScript strict + Tailwind.
- Node 24, npm 11.
- **JSON file store** behind a repository interface (avoids native SQLite build issues on Windows); Postgres later.
- Zod for validation; Vitest for tests; ESLint + Prettier.
- **Mock Fiber JSON-RPC server** for local dev; real FNN v0.10.1 for testnet.
- No ORM, no auth provider, no external services in the MVP.

---

## Repo structure

```
handoff/
  app/
    page.tsx
    sell/page.tsx
    h/[id]/page.tsx
    api/...
  components/
  lib/
    env.ts
    fiber/{rpc,types,invoice,payment,amounts}.ts
    db/{store,repo,types}.ts
    domain/{handoff,order,state-machine}.ts
    http/{errors,validation,handler}.ts
    utils/{ids,time,logger}.ts
  scripts/{mock-fiber.mjs,seed.mjs,e2e.mjs}
  tests/
  docs/
  .env.example
  README.md
```

---

## Domain model

- **Handoff:** id, sellerId, title, description, priceBaseUnits, meetupStart, meetupEnd, location, status (`OPEN` / `RESERVED` / `SOLD` / `CANCELLED`), createdAt.
- **Order:** id, handoffId, buyerLabel, status (`AWAITING_PAYMENT` / `HELD` / `RELEASED` / `CANCELLED` / `EXPIRED`), amountBaseUnits, feeBaseUnits, invoiceAddress, paymentHash, preimage (server-only), paymentStatus, invoiceStatus, createdAt, heldAt, releasedAt, cancelledAt, expiresAt.
- **Event:** id, orderId, type, payload (redacted), createdAt.
- **Seller:** id, name, payoutInvoice? (optional).

---

## State machine

```
AWAITING_PAYMENT -> HELD          (invoice Received + payment Inflight or Success)
AWAITING_PAYMENT -> EXPIRED       (invoice Expired/Cancelled or timeout)
HELD -> RELEASED                  (settle_invoice; then payout)
HELD -> CANCELLED                 (cancel_invoice)
```

Terminal: `RELEASED`, `CANCELLED`, `EXPIRED`.

**Invariants:**
- One active order per handoff.
- No settle unless `HELD`.
- No cancel after `RELEASED`.
- Preimage never in an API response.
- Release/cancel are idempotent by state.

---

## API surface

Seventeen route handlers under `handoff/app/api`. The full request/response contract lives
in [`api.md`](api.md); this is the index.

| Method | Path |
|---|---|
| GET | `/api/health` |
| GET | `/api/fiber/status` |
| GET, POST | `/api/handoffs` |
| GET | `/api/handoffs/:id` |
| POST | `/api/handoffs/:id/orders` |
| GET | `/api/orders/:id` |
| POST | `/api/orders/:id/pay` (platform payer; needs `DEMO_PAYER=true`) |
| POST | `/api/orders/:id/sync` |
| POST | `/api/orders/:id/release` |
| POST | `/api/orders/:id/cancel` |
| GET, POST | `/api/sessions` (`GET` needs `?handoffId=`) |
| GET | `/api/sessions/:id` |
| POST | `/api/sessions/:id/tick` |
| POST | `/api/sessions/:id/stop` |
| POST | `/api/uploads` |
| GET | `/api/uploads/:name` |

---

## Phases and dates

| Phase | Dates | Deliverable | Gate |
|---|---|---|---|
| P0 Docs | 3 Dec | This reference set; open questions | Docs reviewed |
| P1 Validation | 4–5 Dec | 10 interviews, 3 pilot commitments | ≥3/10 would use |
| P2 Engine | 5–7 Dec | Scaffold, mock, RPC client, state machine, tests | Mock E2E passes |
| P3 Loop | 8–10 Dec | Create/pay/status/release/cancel/expiry + UI | Demo 5/5 |
| P4 Real | 11–12 Dec | Real FNN, RUSD channel, real hold + settle | 1 real E2E |
| P5 Polish | 13–14 Dec | UI, errors, mobile, seed, under-the-hood | 10/10 |
| P6 Docs/Video | 15–16 Dec | Docs, judging map, video, pitch | Video recorded |
| P7 Release | 17 Dec | Repository access and documentation | Released |
| Buffer | 18 Dec | Deadline 23:59 UTC | No changes |

---

## Acceptance criteria

- **M1 (mock):** create handoff → order → pay → `HELD` → release → `RELEASED`; mock balances change.
- **M2 (cancel):** `HELD` → cancel → `CANCELLED`; invoice `Cancelled`; handoff `OPEN`.
- **M3 (expiry):** unpaid invoice → `EXPIRED`; handoff `OPEN`.
- **M4 (real):** one real testnet RUSD hold invoice paid, settled, payout sent; payment hashes recorded.
- **M5 (demo):** 10/10 runs; video; docs; judging map.
- **M6 (release):** repository access and documentation ready.

---

## Kill criteria

- No RUSD type script/liquidity by **7 Dec** → use CKB (`Fibt`) for the demo and disclose.
- Cancel-after-`Received` fails on testnet → test settle+refund fallback; document in `07`.
- Real node unavailable by **10 Dec** → mock for UI, but the video must show a real testnet payment.
- Demo not end-to-end by **12 Dec** → cut payout/dispute; ship release/cancel.

---

## Risk register

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| RUSD type script unknown | Med | High | Copy exact from config; fallback CKB |
| Hold cancel semantics | Med | High | Test on testnet day 1; fallback |
| Inbound liquidity | High | High | Fund early; shift balance to relay |
| Node uptime | Med | High | VPS, not laptop; backup store/key |
| Custody/regulatory | Med | Med | Testnet, disclose, roadmap |
| Twine competition | Med | Med | Differentiate goods vs exchange |
| Evidence access | Med | High | Interviews from day 1 |
| Time | High | High | Kill criteria; cut scope |

---

## Working agreement

- One feature at a time; tests with each.
- Update `07-OPEN-QUESTIONS.md` when blocked; never guess.
- Update `06-DECISIONS.md` when a decision changes.
- Commit small, conventional messages.
- The demo script is the source of truth for scope.
