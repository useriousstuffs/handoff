# Demo recording

`handoff-demo-3min.mp4` is the submission demo: **2:58**, 1920×1080, H.264 with an AAC narration
track. It is a scripted take of the real product, not a mock-up — every payment shown settles on CKB
testnet (and one on the testnet cWBTC token rail).

## Scenes

| Time | Screen | Beat |
|---|---|---|
0:00 | landing | the problem: somebody has to go first |
0:26 | seller desk → cWBTC listing | one link; sell / rent / both; CKB **and** a UDT |
0:55 | checkout | lock → pay → "funds secured, not captured" |
1:23 | receipt + proof drawer + matrix | **how it uses Fiber**: RPC, hold invoice, settle, keysend, UDT script |
1:52 | release → settlement; cancel → refund | money moves, or comes back |
2:22 | `/rent` meter, wallet dialog | pay per unit; wallet identity; close |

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
