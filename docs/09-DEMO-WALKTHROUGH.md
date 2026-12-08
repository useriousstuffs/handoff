# 09 — Demo Walkthrough

A three-minute walkthrough of the product, used for recordings and live demos. It shows the real
testnet flow, not the mock.

## The 3-minute walkthrough

| Time | Visual | Voiceover | Proof on screen |
|---|---|---|---|
| 0:00–0:15 | Title and a GPU listing in a chat | "A $600 GPU. The buyer won't prepay. The seller won't hand it over. This trade doesn't happen." | Listing screenshot (redacted) |
| 0:15–0:45 | The two failure modes: prepay scam, fake payment receipt | "Escrow.com takes about 3% and days. A middleman takes 2–5%. So people risk it, or walk away." | Fee comparison |
| 0:45–1:05 | Seller creates a Handoff link | "The seller creates a link: item, price, meetup window." | Seller desk, real form |
| 1:05–1:35 | Buyer opens the link and taps Lock | "The buyer locks funds in a Fiber hold invoice. On testnet the asset is CKB because the Stable++ RUSD faucet is being fixed. The seller sees funds secured, not captured." | Invoice `Received`, payment `Inflight` |
| 1:35–2:05 | Meetup, inspection, buyer taps Release | "They meet. The buyer inspects. One tap releases." | `settle_invoice`; invoice `Paid`; payment `Success`; balances move |
| 2:05–2:35 | Second trade: item not as described, then Cancel | "Not as described? One tap returns the funds." | `cancel_invoice`; invoice `Cancelled` |
| 2:35–2:55 | Same listing, **Start meter** → 2/4 units → **Stop meter** | "Renting instead of buying? The meter pays per unit with invoice-free Fiber payments. Nothing is locked up front, so the seller can't overcharge and the buyer never prepays." | `send_payment` with `keysend: true`; `unitsUsed`, `spent`, `METER STOPPED` |
| 2:55–3:00 | Evidence and roadmap | "One percent, seconds, crypto-native. Starting with one community." | Numbers, roadmap, contact |

Rules: 1080p, clean audio, captions, no secrets, no personal data. Record in a fresh browser
profile and keep a backup take.

Asset disclosure, stated once: the listing, the receipt and the ticker all read **CKB**,
because that is the rail this deployment settles and `DEMO_ASSET=CKB`. RUSD is implemented in
code but deferred while the Stable++ faucet is broken (ADR-015). Do not claim anything was
settled in RUSD.

Meter disclosure, stated once: each tick is a **real, irreversible** Fiber payment; the meter
is capped at the units the buyer authorises and stops itself at the cap. It is not a
subscription and there is no invoice to cancel.

---

## What to show under the hood

Use the Fiber panel or a second window to show:

- invoice address and `payment_hash`
- `get_payment` returning `Inflight`
- `get_invoice` returning `Received` (funds held, not captured)
- `settle_invoice` leading to invoice `Paid` and payment `Success`
- channel `local_balance` / `remote_balance` before and after
- `cancel_invoice` leading to invoice `Cancelled` and payment `Failed`
- the channel funding transaction on the testnet explorer

---

## Disclosures

- Real: Fiber testnet payments, hold invoice, settle and cancel, channel balances.
- Simulated: the demo payer wallet, notifications, chat, delivery proof and fiat off-ramp.
- Custody: the demo escrow node is platform-hosted (testnet only); a non-custodial deployment is
  roadmap.
- Environment: testnet only, no real funds.

---

## Pitch outline

1. Title — Handoff: inspect first, pay safe.
2. Problem — peer-to-peer resale fraud; the trade that never happens.
3. Why now — stablecoin adoption, Fiber hold invoices, v0.10.1.
4. Solution — the three-step loop: lock, inspect, release or cancel.
5. How Fiber works — hold invoice diagram and why it is the right mechanism.
6. Validation — interview plan and pilot status; no interview or pilot results are recorded yet.
7. Business model — 1% fee plus future subscription or API access.
8. Go-to-market — one community, meetup desk, referrals, expansion.
9. Roadmap — general resale, marketplaces, non-custodial, on-ramp.
10. Ask — pilot partners, introductions, feedback.

---

## Common questions

1. **Who holds the funds?** The platform escrow node in this prototype, testnet only and disclosed.
   Production would use per-seller nodes or scoped access.
2. **Why not Escrow.com or a card processor?** Escrow.com costs about 3% and takes days; card rails
   cannot economically handle instant micro-escrow. Fiber settles in seconds for a small fee.
3. **What is simulated?** Fiber payments are real on testnet. The payer wallet, notifications, chat,
   delivery proof and fiat off-ramp are simulated and labelled.
4. **Why Fiber and CKB?** Hold invoices are a native conditional payment; fees are fractions of a
   cent; CKB settles the channels.
5. **How is this different from a P2P exchange?** This is goods escrow with an in-person inspection
   step, not a fiat on-ramp or order book.
6. **What is the wedge?** One crypto community, then adjacent resale, then general resale and social
   commerce.

---

## Recording checklist

- [ ] Fresh browser profile, seeded demo data, no dev overlays.
- [ ] App and node running; channel `ChannelReady`; liquidity verified.
- [ ] 1080p capture; readable font size on mobile segments.
- [ ] Microphone tested; no background noise.
- [ ] Rehearse the three-minute script twice.
- [ ] Record a backup take.
- [ ] Upload unlisted and test the link in an incognito window.

---

## Recording it with AI assistance

What people call an "AI demo video" is three separable steps, and only the middle one is
generative:

1. **Screen capture — scripted, not generated.** `tools/record-demo.mjs` drives the real product
   with Playwright at 1600×900, injects caption overlays, and writes one `handoff-demo.webm` plus
   `captions.srt` and `beats.json`. Every frame shows the actual app and real testnet payments.
2. **Narration — your voice or TTS.** Read `captions.srt`, or generate audio from it with a TTS
   service (ElevenLabs, OpenAI TTS). An AI avatar reading a product demo usually looks worse than
   real footage with a real voice; the SRT timings are the script either way.
3. **Edit — trim, music, captions.** CapCut, Descript or ffmpeg. YouTube accepts `.webm` directly,
   so no conversion is required for an unlisted upload.

### Running the recorder

```bash
# once
npm i -D playwright && npx playwright install chromium
# both instances running against the real nodes, then:
npm run seed            # CKB instance (DATA_DIR=./data)
node tools/record-demo.mjs
```

Env: `CKB_BASE` (default `http://127.0.0.1:3000`), `UDT_BASE` (`:3001`), `OUT_DIR`
(`./demo-video`), `PAYER_RPC` (`:8237`), `ESCROW_PUBKEY`.

Two things the script does because the local pair needs them:

- it **reconnects the Fiber peer** before each payment — the local nodes drop idle sessions, and a
  payment sent over a stale session sits `Inflight` forever;
- it **reloads the receipt after paying** — settlement is asynchronous, and the UI only reflects
  `HELD` once the sync lands.

Output lands in `demo-video/`: a ~50 s webm covering landing → lock → pay → release → cWBTC escrow →
meter ticks → wallet dialog, with a matching SRT.

### The 3-minute narrated cut

The submission video is built from six separately recorded scenes so one slow payment only costs a
take, not the whole video:

```bash
# narration text -> WAV (Windows SAPI here; use your own voice or any TTS)
node tools/record-scenes.mjs        # demo-video/scenes/scene1..6.webm
node tools/build-demo-video.mjs     # muxes audio per scene, concatenates -> handoff-demo-3min.mp4
```

`tools/demo-narration/scene*.txt` holds the script; the SRT produced by the build step is the same
text with timings, so a human voiceover can replace the synthetic track with one ffmpeg command (see
[`demo/README.md`](demo/README.md)).

