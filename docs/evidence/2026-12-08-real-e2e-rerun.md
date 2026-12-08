# 2026-12-08 — Real-FNN scripts re-run (all four pass)

Why: the listing-mode change (mode + salePrice/rentPrice) and the repository cleanup
happened after the last real-testnet run, so the scripts described in the README were never
exercised against the current schema. This run does that from a clean node restart.

Topology: two FNN v0.10.1 nodes on this machine, escrow RPC 8227 / payer RPC 8237, one
200 CKB public channel (`0x7efd8efb…`), payer side 189.33 CKB outbound at the start.

## Two defects found and fixed

1. **The three real-mode scripts still posted the pre-modes listing body.** `price: "0.5"`
   without `mode` now returns `400 VALIDATION_ERROR`, so `npm run e2e:real`, `e2e:real:cancel`
   and `e2e:payout` failed at the first step. They send `mode: "SALE"` + `salePrice` now.
2. **A restarted node forgets its direct peer.** After restarting both FNN processes,
   `list_peers` no longer showed the counterpart, and paying an invoice failed with
   `INSUFFICIENT_LIQUIDITY` (FNN: `max outbound liquidity 0`) although the channel held
   189 CKB. The scripts now reconnect both directions through `scripts/lib/real-peers.mjs`
   before the flow, using `ESCROW_P2P` / `PAYER_P2P` (defaults `/ip4/127.0.0.1/tcp/8228`
   and `/ip4/127.0.0.1/tcp/8238`); the call is idempotent and is logged.
3. **The refund receipt stored a stale payment status.** `cancel_invoice` cancels the
   invoice immediately but the payer session resolves to `Failed` a moment later; the order
   kept `Inflight` forever. `cancelOrder` now polls briefly for the terminal status, the way
   `releaseOrder` already did for settlement.

## Results (production app, `npm run serve:real`, real nodes)

```
npm run e2e:real
  peers: {"escrowToPayer":"connected","payerToEscrow":"connected"}
  orderStatus RELEASED · heldInvoice Received · heldPayment Inflight
  releasedInvoice Paid · releasedPayment Success
  amount 0.5 CKB · fee 0.005 CKB
  REAL APP E2E PASSED

npm run e2e:real:cancel
  orderStatus CANCELLED · invoiceAfterCancel Cancelled · paymentAfterCancel Failed
  handoffStatus OPEN
  REAL CANCEL E2E PASSED

npm run e2e:meter            # rentable listing, 0.164 CKB/unit, 3 ticks
  tick 1/4 spent 0.164 · tick 2/4 spent 0.328 · tick 3/4 spent 0.492
  stopped 200 COMPLETED units 3 spent 0.492 · remoteDelta 49200000
  METER=PASS

npm run e2e:payout
  wrong-amount payout: 400 Payout invoice must be exactly 0.495 CKB … it says 0.5 CKB
  payout saved on listing: true · release 200 RELEASED
  escrow paid out: Success · escrow delta 500000 · payer delta -500000 · fee 500000
  PAYOUT=PASS
```

The run above was executed **after** stopping and restarting both FNN processes, which is
the state that used to break payments; the reconnect inside the scripts is what makes it
pass without manual steps.

## Notes for the next run

- Start nodes with the runbook (§B). The key password used locally is `handoff-test`.
- `npm run e2e:meter` needs a rent-capable listing; `npm run seed` creates four.
- Both scripts and the app use the same nodes, so stop the mock (`npm run mock:fiber`) if
  it is running, and run the app with `npm run serve:real`.
