# 10 — 48-Hour Validation Sprint

> Goal: validate **Handoff** before building the full product. Evidence > opinion.
> Run 3–5 Dec. Decision by **5 Dec, end of day**.

---

## Day 1 — Interviews and one technical test

**10 interviews:** 5 sellers, 5 buyers in crypto Telegram/Discord groups or a local meetup.

**Seller questions**

1. What did you sell last? For how much?
2. How did you handle trust?
3. Have you been scammed or received a fake payment proof? What happened?
4. What did you use instead — middleman, Escrow.com, reputation?
5. What did it cost in fee and time?
6. Would you use instant escrow for 1%?
7. What fee is too high?
8. What proof of delivery would you accept?
9. Would you meet in person? Where?
10. Can I pilot with you this week?

**Buyer questions**

1. What did you buy last? For how much?
2. Did you prepay? Why/why not?
3. Have you lost money? What happened?
4. What would make you feel safe?
5. Would you pay 1% for escrow?
6. What would make you cancel a trade?
7. Would you meet in person?
8. Do you hold RUSD/CKB today?
9. Which communities do you trade in?
10. Can I pilot with you this week?

**Technical test (30 min):**

- Create a hold invoice on testnet with `final_expiry_delta = 24h`.
- Pay it from the payer node.
- Confirm `get_payment = Inflight` and `get_invoice = Received`.
- `settle_invoice` with the preimage; confirm `Paid` / `Success`.
- Repeat with `cancel_invoice`; confirm `Cancelled` / `Failed`.
- Record commands and results in `docs/evidence/`.

---

## Day 2 — Pilots, waitlist, and proof

- Get **3 pilot commitments** and schedule **1 meetup**.
- Publish a one-page landing page + waitlist.
- Run **10 capture/release cycles** on the mock; measure success rate.
- Draft the one-page memo (problem, audience, wedge, evidence, GTM).
- Ask each interviewee: "Who else should I talk to?"

---

## Pass thresholds

| Test | Pass |
|---|---|
| Would use Handoff | ≥ 3/10 |
| Pilot commitments | ≥ 2 |
| Hold window | ≥ 24h verified |
| Capture/release cycles | 10/10 |
| Waitlist | ≥ 10 signups |
| Real wallet/payer readiness | ≥ 3/10 hold RUSD/CKB |

**If pass → build Handoff.**
**If fail → Plan B** (escrow links for crypto-native digital sellers).
**If Plan B fails → Plan C** (ShowUp for crypto-native service businesses).
**If all fail →** ship the most complete demo of the best mechanic, disclose mocks, and win on execution.

---

## Evidence log template

| Name/role | Community | Quote | Volume | Would use? | Next step |
|---|---|---|---|---|---|
| Seller, GPUs | Telegram | "I only trade with reps" | 3/month | Maybe | Intro to rep |
| Buyer, phones | Discord | "I prepaid once and lost $200" | 1/month | Yes | Pilot |

Anonymize names; never store private data or wallet seeds.

---

## Opening script

> "Hi — I'm building a tool that lets two people trade safely without trusting each other: the buyer locks funds, you meet, inspect, then release. No middleman, 1%. Can I ask you five quick questions?"

---

## Red flags

- "I only trade with people I know." → Trust is social; escrow may not be needed for this segment.
- "I use a middleman I trust." → Incumbent; need a cost/speed wedge.
- "I don't hold stablecoins." → Wrong beachhead; find crypto-native users.
- "I wouldn't pay 1%." → Unit economics fail.
- "Meetups are too risky." → Pivot to online digital goods (Plan B).

---

## Decision matrix

| Evidence | Decision |
|---|---|
| Strong (≥3 would use, ≥2 pilots, 10/10 cycles) | Handoff |
| Medium (interest, no pilots) | Narrow to one community/vertical; run 1 pilot |
| Weak (price/trust objections) | Plan B (digital sellers) |
| None | Ship the best demo, disclose, focus on completeness |

---

## Log

| Date | Activity | Result | Next |
|---|---|---|---|
| 2026-12-03 | Docs + node setup | — | Interviews 4 Dec |
