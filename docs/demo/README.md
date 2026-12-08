# Demo recording

`handoff-demo-3min.mp4` is the submission demo: **2:59.6**, 1920×1080, H.264 with an AAC narration
track. It is a scripted take of the real product, not a mock-up — and it is one continuous flow: the
listing created on camera is the listing the buyer locks, releases and pays out later in the same
video.

## Scenes

| Time | Screen | Beat |
|---|---|---|
0:00 | landing, hero tabs (Lock → Inspect → Release → Meter) | **know-how first**: the model in three steps |
0:32 | seller desk → link ready | the seller types the item, picks *Sell or rent*, sets 0.5 CKB and 0.1/unit, adds two photos, publishes |
1:02 | that same link | the buyer locks 0.5 CKB, pays, receipt flips to "funds secured, not captured" |
1:35 | proof drawer + state matrix | **how it uses Fiber**: merchant node's hold invoice, payer node's payment, statuses, no on-chain tx per trade |
2:03 | release → settlement; seller copy → payout | preimage settles the hold, the seller's payout invoice is paid, hash shown |
2:34 | `/rent` meter, wallet dialog | per-unit keysend, capped; JoyID/OKX/UniSat identity; close |

Every click in the narration is the click on screen ("I press Lock", "I press Release, and confirm"),
and the voice explains what the underlying Fiber call does at that moment.

`handoff-demo-3min.srt` holds the narration with timings. The voice is Windows SAPI (Microsoft
David) — intelligible but synthetic. To use your own voice, read the SRT and re-mux:

```bash
ffmpeg -i video.mp4 -i your-voice.wav -c:v copy -c:a aac -b:a 160k -shortest out.mp4
```

## Regenerating it

```bash
npm i -D playwright && npx playwright install chromium
npm i --no-save ffmpeg-static

# both instances running against the real nodes, seeded
node tools/record-scenes.mjs        # -> demo-video/scenes/scene1..6.webm
node tools/build-demo-video.mjs     # -> demo-video/handoff-demo-3min.mp4 + .srt
```

Narration text lives in `tools/demo-narration/scene*.txt`; regenerate the audio with any TTS (or your
own voice) and re-run the build step.

`demo-video/` is gitignored (regenerable output); this folder holds the published cut.

GitHub does not play MP4 inline — the link downloads the file. For a playable link, upload it to
YouTube as unlisted.
