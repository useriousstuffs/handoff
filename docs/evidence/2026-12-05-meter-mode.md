# Evidence — 2026-12-05 — Meter mode (invoice-free streaming payments)

## Why this exists

Escrow is the obvious Fiber use case, so it is the one every submission will have. The
docs point at a second, narrower fit that almost nobody builds: streaming / metered
payments. This record proves it works on real testnet with FNN 0.10.1, and records two
places where the docs and this build disagree.

## Primitive 1 — keysend (invoice-free payment): PROVEN

`send_payment` accepts `keysend: true` with `target_pubkey` + `amount`, and FNN
generates a random hash (`fiber-json-types/src/payment.rs:178,225`). Three ticks of
1 CKB over the existing 200 CKB channel, direct hop, zero fee:

```
tick 1: Success fee 0x0  0x56a6eef7dc…
tick 2: Success fee 0x0  0xea2e9bec78…
tick 3: Success fee 0x0  0x11492fd4e7…
channel before: 200 CKB / 0
channel after:  196.7 CKB / 3 CKB
```

No invoice, no preimage exchange, no settle call. That is the whole meter.

## Primitive 2 — one-way channel: blocked by this build's funding floor

`OpenChannelParams.one_way` exists (`channel.rs:110`), and the docs call unidirectional
channels the natural fit for streaming. But opening one shows the gap:

```
open_channel 10 CKB  -> "The funding amount (1000000000) should be greater than or equal to 10000000000"
open_channel 120 CKB -> accepted, state NegotiatingFunding
escrow log           -> "CKB funding amount 2000000000 is less than required auto-accept
                         minimum 10000000000 … pending manual acceptance"
accept_channel 0 CKB -> "The funding amount (0) should be greater than or equal to 10000000000"
```

Both the auto-accept minimum and the accept call require **>= 100 CKB**, from **both**
sides (`fiber/config.rs:183-198`). The docs say the acceptor "does not contribute any
funds"; in 0.10.1 the acceptor must still fund a 100 CKB reserve. So a one-way channel
costs the merchant 100 CKB per subscriber, which contradicts the "merchant prepays
nothing" story. The stuck channel was abandoned and meter mode was built on a ready
private channel instead. Streaming does not need `one_way`; it needs invoice-free
payments, which work today.

## Meter end-to-end: PASS

`node scripts/session-e2e.mjs` against the production build, real FNN escrow 8227 and
payer 8237:

```
listing ho_2b03d8f768e54b9dbfae8daa @ 0.5 CKB/unit
start: 200  ses_8cbaf55c42a84f3bb93627ea  RUNNING  4 units, cap 2 CKB
tick 1/4: spent 0.5 CKB
tick 2/4: spent 1 CKB
tick 3/4: spent 1.5 CKB
stopped: 200 COMPLETED units 3 spent 1.5
channels before: 58,650,000,000 / 1,350,000,000 shannons
channels after:  58,500,000,000 / 1,500,000,000 shannons
remoteDelta: 150,000,000 shannons  (= 3 x 0.5 CKB)
METER=PASS
```

Note the balance check sums *all* channels to the peer: Fiber routed over the other
channel than the one the session recorded, so a single-channel assertion was wrong.

UI: `Start meter` → ticks every 4s → badge `METER RUNNING`, `2/4 units used`,
`1 CKB paid so far` → `Stop meter` → `METER STOPPED`. Screenshots
`.ux-evidence/…/meter-running.png`, `meter-stopped.png`.

## Bug found while testing: `state_flags` shape

`ChannelState` is a serde **tag/content** enum:

```rust
#[serde(tag = "state_name", content = "state_flags")]
pub enum ChannelState { … }   // fiber-json-types/src/channel.rs:382
```

So `state_flags` is a single pipe-joined string when the state carries flags
(`"OUR_INIT_SENT|INIT_SENT"`) and is **absent** for `ChannelReady` / `Stale`. It is never
an array, despite the docs example showing `["PublicChannel"]`.

Our schema originally required an array. That never surfaced while every channel was
`ChannelReady` (no field at all), but the moment a channel entered `NegotiatingFunding`
the parse threw and every Fiber-dependent route answered `502 FIBER_RPC_ERROR`. Fixed to
`z.string().optional()` in `lib/fiber/rpc.ts`, with `tests/channel-flags.test.ts` covering
both shapes.

## What this does not do

- No `shutdown_channel` in the flow: the channel stays open and is reused across
  sessions. Closing it is a separate, on-chain action.
- Ticks are irreversible. There is no invoice to cancel, so the cap is enforced
  server-side before each tick (`maxTicks`).
- The tick scheduler runs in the app process and drives the platform payer node. If it
  dies mid-session, the meter stops earning; nothing is lost.

## Verification

```
npx tsc --noEmit    clean
npx vitest run      11 files, 61 tests passed
npm run e2e:meter   METER=PASS (real testnet)
```
