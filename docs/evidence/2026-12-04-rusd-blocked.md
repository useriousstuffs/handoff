# Evidence — 2026-12-04 — Real RUSD faucet blocked

> **Resolution (2026-12-04):** the hackathon instructor advised participants to **use the CKB
> faucet for now** while the RUSD faucet is being fixed. The demo therefore settles in
> **CKB (`Fibt`)** — see ADR-015. This document stays as the record of *why*, and as the
> checklist for switching back to RUSD once the faucet works.

## Summary

The Stable++ RUSD faucet is **not usable for our payer address right now**. The faucet
account holds **552,060 RUSD**, the hardcoded key matches the faucet lock, and the RUSD
type script/cell dep match the on-chain RUSD cell. Every claim attempt fails with the
RUSD contract’s validation error **26**, including a **1 RUSD self-transfer**, so this
is not an address allowlist or a balance issue.

## Faucet facts

```
faucet address: ckt1qzda0cr08m85hc8jlnfp3zer7xulejywt49kt2rr0vthywaa50xwsqvhqs4xc3h2tqj9w5nwu87wax8er05mgngmx2uj3
faucet lock:    0x97042a6c46ea582457526ee1fcee98f91be9b44d
RUSD cell:      0xeab0c97b720693483f7393bee21c180f85fc22df4de91f5944680209fe0bc99b:1
RUSD amount:    552,060 RUSD (capacity 142 CKB)
```

The faucet key `0xc242…` derives exactly that lock/address, so the key is not stale.
The RUSD type script and the code dep resolve to the current on-chain RUSD deployment.

## Attempts

| Amount | Destination | Result |
|---|---|---|
| 20 RUSD | payer | `TransactionFailedToVerify`, Inputs[0].Type, error 26 |
| 10 RUSD | payer | same |
| 5 RUSD | payer | same |
| 1 RUSD | payer | same |
| 1 RUSD | faucet itself | same |

The faucet UI’s RUSD claim button calls the same client-side transfer function, so a
manual wallet-connected claim would hit the same error.

## Contract identity

The RUSD type script code is **Stable++’s `stablepp-usdpp-typescript`** (strings:
`contracts/stablepp-usdpp-typescript/src/entry.rs`, `OpenVault`, `AdjustVault`,
`CloseVault`, and deltas for user/admin/intent lock hashes). It is **not stock xUDT**;
plain transfers appear to require Stable++-specific transaction rules that the faucet
builder does not satisfy. This is an external faucet/contract mismatch, not a Handoff
bug.

## What is still proven

[`2026-12-04-real-testnet.md`](2026-12-04-real-testnet.md) proves the full Fiber hold
lifecycle on real testnet with **CKB (`Fibt`)**: `Received → Paid/Success` and
`Received → Cancelled/Failed`, 500 CKB channel, 5 CKB settled.

## What is ready for RUSD

Once the payer address receives **≥5 RUSD** (working faucet, Stable++ wallet transfer,
or DevRel), run:

```bash
npm run smoke:rusd
```

It opens a 10 RUSD channel to the escrow node, creates a 5 RUSD hold invoice, pays it
from the payer, confirms `Received`/`Inflight`, and settles it. The script preflights
the payer’s on-chain RUSD balance and exits with a clear message while it is still 0
(verified: `payer RUSD balance: 0 base units`).

Payer address for a manual RUSD transfer:

```
ckt1qzda0cr08m85hc8jlnfp3zer7xulejywt49kt2rr0vthywaa50xwsqtn00x47gahkqj053ljxutk6sfceytv3qqeatkj0
```

## Ask for Stable++ / Fiber DevRel

1. Is the Stable++ RUSD faucet on `testnet0815.stablepp.xyz` expected to work against the
   current `stablepp-usdpp-typescript` deployment?
2. If not, what is the supported way to obtain testnet RUSD (wallet flow/API)?
3. Does the RUSD type script allow direct transfers to an arbitrary secp256k1 lock, and
   does it allow RUSD-funded Fiber channel funding locks?
