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
| GET | `/api/health` | — | `status` (`ok`/`degraded`), `demoMode`, `demoPayer`, `asset`, `feeBps`, `holdWindowHours`, `fiber` (`null` when the node is down) |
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

`createHandoffSchema`:

```ts
{
  title: string            // 3..120
  description: string      // 3..600
  price: string            // /^\d+(\.\d{1,8})?$/, > 0
  meetupStart: string      // ISO datetime
  meetupEnd: string        // ISO datetime, after meetupStart
  location: string         // 3..140
  images: string[]         // 2..6, each "/api/uploads/<name>.(jpg|png|webp)"
  sellerName?: string      // 1..60
}
```

The listing's `asset` is **not** client-supplied: `createHandoff` stamps
`DEMO_ASSET` so a listing can never advertise an asset the deployment cannot settle.

## Orders (escrow)

| Method | Path | Body | Returns |
|---|---|---|---|
| POST | `/api/handoffs/:id/orders` | `{ buyerLabel?: string }` (1..60, default `"Demo buyer"`) | `PublicOrder` |
| GET | `/api/orders/:id` | — | `{ order: PublicOrder, events: Event[] }` |
| POST | `/api/orders/:id/pay` | — | `PublicOrder` (payer node sends the payment) |
| POST | `/api/orders/:id/sync` | — | `PublicOrder` (re-reads invoice + payment) |
| POST | `/api/orders/:id/release` | — | `PublicOrder` (settles with the stored preimage) |
| POST | `/api/orders/:id/cancel` | — | `PublicOrder` (cancels the held payment) |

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
  two concurrent starts cannot both pass it. A second start returns `409 CONFLICT`.
- **Idle meters are abandoned.** A `RUNNING` session with no tick for 30 minutes is closed
  when the next start evaluates it, so a crashed client cannot block a listing forever.
- **Closed listings cannot be metered.** `SOLD` / `CANCELLED` returns `409 CONFLICT`.
- **The cap is server-side.** `tick` returns `409 CONFLICT` when the meter is not running
  or already at `maxUnits`; reaching the cap marks the session `COMPLETED`.
- **Ticks are irreversible.** There is no invoice to cancel, so a failed `send_payment`
  marks the session `FAILED` with `lastError` and no amount is counted.
- The session picks any `ChannelReady` channel with enough outbound balance in the
  configured asset; it does not open channels.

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
| `npm run smoke:photos` | upload + listing photo rules |
| `npm run smoke:rusd` | RUSD preflight; exits clearly while the Stable++ faucet is broken |
