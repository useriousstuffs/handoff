# HTTP API reference

Derived from the route handlers in `handoff/app/api/**/route.ts`, the zod schemas in
`lib/http/validation.ts`, and the error mapping in `lib/http/errors.ts`. If this file and
the code disagree, the code is right.

## Envelope

Every JSON route returns the same shape:

```jsonc
{ "ok": true,  "data": { /* payload */ } }
{ "ok": false, "error": { "code": "CONFLICT", "message": "…", "details": { } } }
```

`details` is present only for some errors (for example the asset-mismatch guard includes
`{ handoffAsset, configAsset }`).

## Error codes

| `code` | Typical status | When |
|---|---|---|
| `VALIDATION_ERROR` | 400 | zod failure, malformed JSON body, missing query param |
| `NOT_FOUND` | 404 | unknown handoff, order or session; unknown upload name |
| `CONFLICT` | 409 | listing already reserved, wrong state, second running meter, asset mismatch, listing closed |
| `INSUFFICIENT_LIQUIDITY` | 409 | no ready channel with enough outbound balance for a meter |
| `PAYMENT_FAILED` | 409 | Fiber could not route or the payment failed |
| `INVOICE_EXPIRED` | 410 | invoice past its expiry |
| `FIBER_UNAVAILABLE` | 503 | node unreachable or peer handshake incomplete |
| `FIBER_RPC_ERROR` | 502 | node rejected the request for another reason |
| `INTERNAL_ERROR` | 500 | unexpected server fault (logged as `app.unhandled` / `app.syntax_error`) |

Validation failures include `details: [{ path, message }]`.

## Configuration and health

| Method | Path | Body | Returns |
|---|---|---|---|
| GET | `/api/health` | — | `status` (`ok`/`degraded`), `demoMode`, `demoPayer`, `asset`, `feeBps`, `holdWindowHours`, `commit` (short git SHA on Vercel, `null` locally), `fiber` (`null` when the node is down) |
| GET | `/api/fiber/status` | — | `version`, `pubkey`, `demoMode`, `demoPayer`, `asset`, `channels[{ channelId, state, local, remote }]`, `otherAssetChannels` |

`asset`, `feeBps` and `holdWindowHours` are deployment config and are returned by
`/api/health` even in the `degraded` case, because the UI hydrates its ticker and copy
from them.

## Listings

| Method | Path | Body | Returns |
|---|---|---|---|
| GET | `/api/handoffs` | — | `{ handoffs: Handoff[] }` newest first |
| POST | `/api/handoffs` | `createHandoffSchema` | the created `Handoff` |
| GET | `/api/handoffs/:id` | — | `{ handoff, order: PublicOrder \| null }` (active order only) |
| PATCH | `/api/handoffs/:id` | `updateHandoffSchema` | `{ handoff, order }` with new mode and prices |

`POST /api/handoffs/:id/orders` takes `{ buyerLabel?: string, buyerAddress?: string }`. The address
is optional, must be a CKB bech32 address (`ckb1…` or `ckt1…`) and is **identity only**: it is stored
on the order and shown on the receipt, while the payment still comes from the configured Fiber
payer. Nothing in this field can move funds.

`updateHandoffSchema` is the mode/prices subset of the create schema:

```ts
{ mode: 'SALE' | 'RENT' | 'BOTH', salePrice?: string, rentPrice?: string }
```

Editing is intentionally narrow — title, description, photos and meetup stay fixed, because a
link may already be in a buyer's chat. The server refuses (`409`) while:

- the listing is not `OPEN` (reserved, sold or cancelled);
- a buyer holds it (`AWAITING_PAYMENT` or `HELD`);
- a meter is running on it.

A sale-price change (or switching to rent-only) clears any stored `payoutInvoice`, because
that invoice was created for the old net amount and would no longer match.

`createHandoffSchema`:

```ts
{
  title: string            // 3..120
  description: string      // 3..600
  mode: 'SALE' | 'RENT' | 'BOTH'
  salePrice?: string       // required for SALE and BOTH, ignored for RENT
  rentPrice?: string       // per unit, required for RENT and BOTH, ignored for SALE
  meetupStart: string      // ISO datetime
  meetupEnd: string        // ISO datetime, after meetupStart
  location: string         // 3..140
  images: string[]         // 2..6, each "/api/uploads/<name>.(jpg|png|webp)"
  sellerName?: string      // 1..60
}
```

A listing declares what it is for. `SALE` stores a sale price only, `RENT` stores a
per-unit price only, `BOTH` stores both. The server drops the price that does not apply, and
every flow checks the mode before doing anything:

- `POST /handoffs/:id/orders` on a rent-only listing → `409` ("This listing is for rent
  only");
- `POST /api/sessions` on a sale-only listing → `409` ("This listing is for sale only");
- `POST /handoffs/:id/payout` on a rent-only listing → `409` (there is no escrow payout).

The listing's `asset` is **not** client-supplied: `createHandoff` stamps `DEMO_ASSET` so a
listing can never advertise an asset the deployment cannot settle.

## Orders (escrow)

| Method | Path | Body | Returns |
|---|---|---|---|
| POST | `/api/handoffs/:id/orders` | `{ buyerLabel?: string }` (1..60, default `"Demo buyer"`) | `PublicOrder` |
| GET | `/api/orders/:id` | — | `{ order: PublicOrder, events: Event[] }` |
| POST | `/api/orders/:id/pay` | — | `PublicOrder` (payer node sends the payment) |
| POST | `/api/orders/:id/sync` | — | `PublicOrder` (re-reads invoice + payment) |
| POST | `/api/orders/:id/release` | — | `PublicOrder` (settles with the stored preimage, then pays the seller invoice if one is set) |
| POST | `/api/orders/:id/cancel` | — | `PublicOrder` (cancels the held payment) |

### Seller payout

| Method | Path | Body | Returns |
|---|---|---|---|
| POST | `/api/handoffs/:id/payout` | `{ payoutInvoice: string }` | `{ handoff, order }` with the payout invoice stored |

The seller supplies a Fiber invoice created by **their own node** for the net amount
(`price − sellerFee`). The server calls `parse_invoice` on the escrow node and rejects the
request (`400 VALIDATION_ERROR`) unless:

- `currency` matches the deployment (`Fibt` on testnet);
- the asset matches: a CKB deployment rejects a UDT invoice and vice versa (the parsed
  `CkbInvoice` exposes UDT as a `udt_script` attribute, not a typed field);
- the invoice states an amount and it equals the net **exactly**.

`paySeller` re-runs the same checks before moving money, so a fee change between saving and
release cannot mispay. At release the escrow node settles the buyer's hold and then
`send_payment`s the payout invoice; the resulting hash is stored as `payoutPaymentHash` and
polled briefly so the receipt records `Success` rather than a stale `Inflight`. Without a
payout invoice the balance simply stays in the merchant node, and the receipt says so.

`PublicOrder` is the stored order **minus `preimage`** (`lib/domain/order-view.ts`). The
preimage is the release secret and never leaves the server; `release` reads it from the
record.

`POST /handoffs/:id/orders` fails with `409 CONFLICT` when:

- another order is `AWAITING_PAYMENT` or `HELD` on that listing;
- the listing's stored asset differs from the configured asset (the guard runs before any
  Fiber call, so no invoice is minted);
- the listing is not `OPEN`.

`pay` is the platform payer node, not a browser wallet. It is available whenever
`DEMO_PAYER=true`; set `DEMO_PAYER=false` for a deployment that pays from elsewhere.


## Meter sessions

A meter pays per unit of use with **invoice-free keysend** payments from the payer node to
the merchant node. Each tick is a real payment; nothing is locked up front.

| Method | Path | Body | Returns |
|---|---|---|---|
| POST | `/api/sessions` | `{ handoffId: string, maxUnits: 1..240 }` | `SessionView` |
| GET | `/api/sessions?handoffId=<id>` | — | `{ sessions: SessionView[] }` newest first |
| GET | `/api/sessions/:id` | — | `SessionView` |
| POST | `/api/sessions/:id/tick` | — | `SessionView` after one payment |
| POST | `/api/sessions/:id/stop` | — | `SessionView` marked `COMPLETED` |

```ts
type SessionView = {
  id: string;
  handoffId: string;
  status: 'RUNNING' | 'COMPLETED' | 'FAILED';
  asset: 'CKB' | 'RUSD';
  amountPerUnit: string;   // formatted from the listing price
  maxUnits: number;
  unitsUsed: number;
  unitsRemaining: number;
  spent: string;
  remainingCap: string;
  channelId: string;
  createdAt: string;
  stoppedAt?: string;
  lastError?: string;
  ticks: Array<{ paymentHash: string; status: string; at: string }>;
};
```

Rules enforced by the server (`lib/domain/sessions.ts`, `lib/db/repo.ts`):

- **One running meter per listing.** The check runs inside the JSON store's write lock, so
  two concurrent starts cannot both pass it on one server instance. A second start returns
  `409 CONFLICT`. With a shared KV store across instances the lock is per instance, so two
  instances could still race; the demo runs a single instance per session.
- **Idle meters are abandoned.** A `RUNNING` session with no tick for 30 minutes is closed
  when the next start evaluates it, so a crashed client cannot block a listing forever.
- **Closed listings cannot be metered.** `SOLD` / `CANCELLED` returns `409 CONFLICT`.
- **One tick at a time.** A second `tick` while one is in flight on the same instance
  returns `409 CONFLICT`; this is what stops a double-click from paying twice for the
  same unit.
- **The cap is enforced on money, not on clicks.** `unitsUsed` counts `Success` and
  `Inflight` ticks; a `Failed` tick is kept for audit but does not consume a unit. `tick`
  returns `409 CONFLICT` when the meter is not running or at `maxUnits`.
- **Ticks cannot carry a caller-supplied hash.** FNN rejects keysend with
  `payment_hash` set ("keysend payment should not have payment_hash"), so the node generates
  it. If `send_payment` throws after dispatch, the server re-reads the channel's outbound
  balance: when it dropped by the tick amount, a pending tick is recorded so the cap
  accounts for the money; otherwise nothing left the node and the session stays retryable.
- **Async settlement is reconciled.** A tick can land as `Inflight`; `GET /sessions`,
  `GET /sessions/:id` and `stop` re-read those payments and move them to `Success`
  (counting the amount) or `Failed`.
- **Spend guard.** A session may authorise at most `MAX_SESSION_SHARE_PERCENT` (25%) of the
  channel's outbound balance: `cap * 100 <= local * 25`. This keeps a single session — or a
  script pretending to be a buyer — from draining the platform payer node. Exceeding it
  returns `409 INSUFFICIENT_LIQUIDITY` with the cap and the limit in the message.
- **Ticks are irreversible.** There is no invoice to cancel, so a failed `send_payment`
  leaves the session running with `lastError` and no amount counted.
- The session picks any `ChannelReady` channel that satisfies the spend guard; it does not
  open channels.

## Uploads

| Method | Path | Body | Returns |
|---|---|---|---|
| POST | `/api/uploads` | `multipart/form-data` with `files` (1..6) | `{ images: string[] }` (`/api/uploads/<name>.<ext>`) |
| GET | `/api/uploads/:name` | — | raw bytes, `cache-control: public, max-age=31536000, immutable` |

Limits (`lib/domain/uploads.ts`): 5 MB per file, 12 MB total, `image/jpeg` / `image/png` /
`image/webp`, and the type is checked by **sniffing the bytes**, not the declared MIME.
Names are generated UUIDs and validated against `^[a-z0-9-]+\.(jpg|png|webp)$`, so path
traversal is rejected.

## Not exposed

- The Fiber RPC itself is never proxied; only the domain functions above call it.
- Preimages, private keys and node tokens are not returned by any route.
- There is no endpoint to open or close channels, or to pay a seller's invoice; channel ops
  are run by scripts (`scripts/serve-real.ps1`, `scripts/session-e2e.mjs`).

## Scripts that exercise this API

| Script | What it proves |
|---|---|
| `npm run verify` | mock rail: create → pay → HELD → release, and cancel |
| `npm run e2e:real` | real FNN testnet settle through the HTTP API |
| `npm run e2e:real:cancel` | real FNN testnet refund through the HTTP API |
| `npm run e2e:meter` | real FNN testnet meter: start, duplicate-start 409, 3 keysend ticks, stop |
| `npm run e2e:payout` | real FNN testnet payout: wrong amount rejected, correct invoice saved, release pays it, fee conservation asserted |
| `npm run smoke:photos` | upload + listing photo rules |
| `npm run smoke:rusd` | RUSD preflight; exits clearly while the Stable++ faucet is broken |
