# 01 — Product Brief: Handoff

## One-liner

**Escrow for crypto-native P2P resale. Inspect first. Pay safe.**

---

## The problem

Buying a GPU, phone, hardware wallet, or sneakers from someone in a Telegram/Discord group is a trust exercise:

- The buyer won't prepay — the seller might disappear.
- The seller won't hand over first — the buyer might not pay.
- Local middlemen take 2–5% and are slow/unavailable.
- Escrow.com charges roughly 3%+, takes days, and requires KYC/fiat.
- Smart-contract escrow is chain-specific, gas-heavy, and has no dispute layer.

Result: trades don't happen, or people risk it and get burned.

---

## Audience (beachhead)

Crypto-native buyers and sellers in Telegram/Discord groups and local crypto meetups trading **physical goods**: GPUs, phones, hardware wallets, sneakers, camera gear.

Start with **one local crypto community/meetup**. Expand online after the loop works.

**Why this beachhead:** both sides already hold stablecoins (no on-ramp problem); fraud pain is acute; meetups are short; transaction values are high enough for a 1% fee to matter.

---

## The insight

A **hold invoice** is a programmable conditional payment. It gives the buyer "inspect first" and the seller "funds guaranteed" without a custodian. Card rails can't do this at 1%; Escrow.com can't do it in seconds.

---

## The solution (one loop)

1. Seller creates a link: item, price, meetup window, public location. (The product thesis
   prices in RUSD; the shipped demo prices and settles in CKB — see ADR-015.)
2. Buyer opens the link, taps **Lock funds** → a hold invoice is created.
3. Funds are locked; the seller sees **"secured, not captured."**
4. They meet; the buyer inspects.
5. Buyer taps **Release** → `settle_invoice` → seller is paid (minus 1%).
6. Item not as described → buyer taps **Cancel** → `cancel_invoice` → funds return.
7. Buyer doesn't show → the hold expires → funds return; seller can leave a review.

---

## Why Fiber

- **Hold invoice** (`payment_hash` only, preimage secret) is the escrow primitive.
- **RUSD** stablecoin gives stable pricing.
- **Near-zero fees** make a 1% take rate viable.
- **Instant settlement**, no chargebacks.
- **Multi-hop** routing; public relays mean no direct channel is required.
- **`final_expiry_delta` supports 16 hours to 14 days** (verified in v0.10.1 source), so a 24–48h meetup hold is feasible.

---

## Why now

- Stablecoin adoption is growing in crypto communities and emerging markets.
- P2P resale fraud is common; escrow alternatives are slow and expensive.
- Fiber v0.10.1 has hold invoices, RUSD, browser/WASM wallets, and public testnet relays.
- The infrastructure hackathon produced reusable components (Clasp, FiberPass, etc.).

---

## Competition

| Alternative | Fee / speed | Weakness |
|---|---|---|
| Escrow.com | ~3%+, days, KYC | Slow, expensive, fiat |
| Local middleman | 2–5%, manual | Availability, trust |
| Smart-contract escrow | Gas, chain-specific | UX, no dispute layer |
| Twine | Non-custodial CKB/fiat P2P | Currency exchange, not goods escrow |
| "Just trust me" | Free | Fraud |

**Our wedge:** instant, 1%, crypto-native, goods-specific meetup flow.

---

## Business model

- **1% of GMV** (minimum $0.50), deducted from the seller payout.
- Later: buyer-protection subscription, marketplace API, general resale.
- Unit economics: Fiber fee is fractions of a cent; 1% take rate; no chargebacks; gross margin >95%.
- Example: 100 trades/month × $200 average = $20k GMV = $200/month per community; 50 communities = $10k MRR.

---

## Go-to-market

- Beachhead: one local crypto meetup/Telegram group.
- "Escrow desk" at meetups; QR links; seller referrals.
- Partner with meetup organizers; 0% for the first 10 trades.
- Content: "How to buy a GPU safely in [city]."
- Expand: online crypto sellers → general resale/social commerce via on-ramp.

---

## Evidence plan (15 days)

- 10 interviews (5 sellers, 5 buyers) — record quotes and numbers.
- 3 pilot trades at a meetup.
- 1 meetup "escrow desk."
- 20 waitlist signups.
- Metrics: GMV protected, release time, dispute rate, fee vs alternatives.

---

## Scope (MVP)

**In:** link creation, hold invoice, payment polling, release, cancel, expiry, seller dashboard, buyer checkout, under-the-hood panel, mock + real testnet.

**Out:** marketplace listings/search, chat, shipping, disputes/arbitration, fiat on-ramp/off-ramp, KYC, mobile apps, mainnet, multi-asset beyond RUSD/CKB, notifications beyond in-app.

---

## Demo narrative

> "A $600 GPU. The buyer won't prepay. The seller won't hand it over. Handoff locks the funds; they meet; the buyer inspects; one tap releases. If it's not as described, one tap refunds. The seller pays 1%, not 3%, and gets paid in seconds."

---

## Success metrics

- 3 real pilot trades; 0 disputes; <60s release; 10 interviews; 20 waitlist; demo 10/10.

---

## Risks and mitigations

| Risk | Mitigation |
|---|---|
| Niche beachhead | Start crypto-native; expand to general resale |
| Custody/regulatory | Testnet; disclose; per-seller nodes/Clasp later |
| Disputes | In-person inspection; release/cancel only in MVP |
| Twine adjacency | Differentiate exchange vs goods escrow |
| Physical safety | Public meetups; small values first |
| Payer wallet | Crypto-native only; no on-ramp |

---

## Non-negotiable disclosures

- Platform-hosted seller node = **custodial MVP** (testnet only).
- Demo payer wallet = simulated buyer; real wallet is roadmap.
- Testnet only.
- No fiat off-ramp/KYC.
