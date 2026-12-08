# Demo recording

**The demo video is hosted on Google Drive:**
[3-minute walkthrough](https://drive.google.com/file/d/1B7UVmxnYJnpzMRc9l0bV6gDgKVqWfvh1/view?usp=sharing)
— 2:59.6, 1920×1080, narrated. It is not committed to the repository (16 MB binary); the link is
the source of truth, and the recording can be regenerated from this repo.

> Sharing must be **Anyone with the link** for judges to open it.

It is a scripted take of the real product, not a mock-up, and one continuous flow: the listing
created on camera is the listing the buyer locks, releases and pays out later in the same video.

## Scenes

| Time | Screen | Beat |
|---|---|---|
0:00 | landing, hero tabs (Lock → Inspect → Release → Meter) | **know-how first**: the model in three steps |
0:32 | seller desk → link ready | the seller types the item, picks *Sell or rent*, sets 0.5 CKB and 0.1/unit, adds two photos, publishes |
1:02 | that same link | the buyer locks 0.5 CKB, pays, receipt flips to "funds secured, not captured" |
1:35 | proof drawer + state matrix | **how it uses Fiber**: the merchant node's hold invoice, the payer node's payment, statuses, no on-chain tx per trade |
2:03 | release → settlement; seller copy → payout | the preimage settles the hold, the seller's payout invoice is paid, hash shown |
2:34 | `/rent` meter, wallet dialog | per-unit keysend, capped; JoyID/OKX/UniSat identity; close |

Every click in the narration is the click on screen ("I press Lock", "I press Release, and
confirm"), and the voice explains the Fiber call behind it.

## Regenerating it

```bash
npm i -D playwright && npx playwright install chromium
npm i --no-save ffmpeg-static

# both instances running against the real nodes, seeded
node tools/record-scenes.mjs        # -> demo-video/scenes/scene1..6.webm
node tools/build-demo-video.mjs     # -> demo-video/handoff-demo-3min.mp4 + .srt
```

Narration text lives in `tools/demo-narration/scene*.txt`; render it with any TTS or your own voice,
then re-run the build. `demo-video/` is gitignored — only the Drive link is published.
