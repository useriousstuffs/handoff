# 2026-12-04 — Factual corrections (CKB and Fiber claims)

A pass over the user-facing copy and the code for statements that the Fiber and CKB documentation
does not support. Every correction below cites the source used.

## 1. Settlement is off-chain, not on-chain

**Source:** [How Fiber Network Works](https://www.fiber.world/docs/how-it-works) — "Participants
lock assets on-chain when opening a channel, exchange signed state updates directly while the
channel is active, and return to Layer 1 when closing or disputing the channel." and "Layer 1
operations change only when channels are opened or closed."

The app previously described `settle_invoice` as "on-chain settlement" and said the channel balance
"moves on-chain". That is wrong: settling a hold invoice is a channel state update between the two
nodes; CKB is used to fund the channel, to settle balances when the channel closes, and to enforce
disputes.

Corrected in:

- `README.md` — feature table, sequence diagram, chain bullet, tech-stack row, plus a new "Where
  settlement happens" note with the source link.
- `docs/architecture.md` — release step and the protocol-scripts paragraph.
- `docs/smart-contracts.md` — explicit paragraph after the interaction list.
- `docs/evidence/2026-12-04-real-app-e2e.md` — "on-chain settlement" and "value moved on-chain"
  reworded to the channel.
- `docs/09-DEMO-WALKTHROUGH.md` — "we settle in CKB" corrected to "the asset is CKB".

## 2. Landing stat removed

The landing page showed a `< 3 sec` stat for "Hold settlement finality". No measurement backs that
number, and the wording implied on-chain settlement. It now reads **Off-chain / Balances update in
the channel**, which matches the documentation. Verified at 320/390/768/1440: no overflow, no
console errors.

## 3. "Payout address" claim removed

The released-state receipt told the seller the money "was released to your payout address". No
payout address exists in the product: `payoutInvoice` is modelled but no API sets it. The copy now
reads "released to the seller", which is what actually happens.

## 4. Fee rounding now matches between layers

The backend floored the 1% fee (`amount * bps / 10000`), while the UI rounded half-up
(`(units + 50) / 100`). For a price whose 1% lands on a fractional base unit, the receipt and the
stored order could disagree by one unit.

- Extracted `lib/domain/fees.ts` with half-up rounding and used it in `createOrder`.
- `tests/fees.test.ts` asserts the backend function equals the UI breakdown for sample prices,
  including `0.00000005` and `999.99999999`.

## 5. PNG signature tightened

`lib/domain/uploads.ts` recognised PNG by its first four bytes. The full eight-byte signature
(`89 50 4E 47 0D 0A 1A 0A`) is now checked; `tests/uploads.test.ts` still passes.

## 6. Verified, not changed

- **RUSD has 8 decimals.** The Fiber stablecoin guide states: "This Testnet RUSD has 8 display
  decimals … 100000000 = 1 RUSD" and "CKB independently uses 8 decimal places (1 CKB = 100000000
  shannons)". The code's `decimals: 8` for both assets is correct; the citation was added to
  `docs/04-FIBER.md`.
- **Invoice currency** is `Fibt` on testnet, as the same guide states and `lib/fiber/chain.ts`
  derives from `node_info.chain_hash`.
- **`list_channels` state shape** (`state.state_name`, `state.state_flags`) matches the guide and the
  client schema.
- **0 chargebacks / 24h hold window** remain: Fiber has no chargeback mechanism, and
  `final_expiry_delta` is 24 hours.

## Verification

```
tsc --noEmit           clean
next build             clean, no warnings
eslint design lib tests 0 problems
vitest                 55 tests, 8 files
copy probe             320/390/768/1440: 0 overflow, 0 console errors
flow suite             58 steps, 0 failures
```
