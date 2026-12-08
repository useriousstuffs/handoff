// Muxes the narration onto each scene and concatenates into the final 3-minute MP4.
//
//   node tools/build-demo-video.mjs
//
// Needs `ffmpeg-static` (npm i --no-save ffmpeg-static) or FFMPEG env pointing at a binary.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const ffmpeg = process.env.FFMPEG || require("ffmpeg-static");

const OUT = path.resolve(process.env.OUT_DIR || "demo-video");
const SCENES = path.join(OUT, "scenes");
const NARRATION = path.resolve("tools/demo-narration");
const FINAL = path.join(OUT, "handoff-demo-3min.mp4");

function wavSeconds(file) {
  const b = fs.readFileSync(file);
  let off = 12;
  let fmt = null;
  let dataSize = 0;
  while (off + 8 <= b.length) {
    const id = b.toString("ascii", off, off + 4);
    const size = b.readUInt32LE(off + 4);
    if (id === "fmt ") {
      fmt = { channels: b.readUInt16LE(off + 10), rate: b.readUInt32LE(off + 12), bits: b.readUInt16LE(off + 22) };
    } else if (id === "data") {
      dataSize = size;
    }
    off += 8 + size + (size % 2);
  }
  return dataSize / (fmt.rate * fmt.channels * (fmt.bits / 8));
}

function probeSeconds(file) {
  try {
    execFileSync(ffmpeg, ["-i", file], { stdio: ["ignore", "pipe", "pipe"] });
  } catch (error) {
    const text = String(error.stderr ?? "");
    const match = text.match(/Duration:\s*(\d+):(\d+):(\d+\.\d+)/);
    if (match) return Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]);
  }
  return 0;
}

const run = (args) => execFileSync(ffmpeg, args, { stdio: ["ignore", "pipe", "pipe"] });

const clips = [];
const srt = [];
let timeline = 0;

for (const n of [1, 2, 3, 4, 5, 6]) {
  const video = path.join(SCENES, `scene${n}.webm`);
  const audio = path.join(NARRATION, `scene${n}.wav`);
  if (!fs.existsSync(video) || !fs.existsSync(audio)) throw new Error(`missing scene${n} input`);

  const audioLength = wavSeconds(audio);
  const videoLength = probeSeconds(video);
  const pad = Math.max(0.5, audioLength - videoLength + 0.5);
  const clip = path.join(SCENES, `scene${n}.mp4`);

  run([
    "-y",
    "-i", video,
    "-i", audio,
    "-filter_complex",
    `[0:v]scale=1920:1080:flags=lanczos,format=yuv420p,fps=30,tpad=stop_mode=clone:stop_duration=${pad.toFixed(2)}[v]`,
    "-map", "[v]",
    "-map", "1:a",
    "-c:v", "libx264",
    "-preset", "veryfast",
    "-crf", "20",
    "-c:a", "aac",
    "-b:a", "160k",
    "-ar", "44100",
    "-shortest",
    clip,
  ]);

  const text = fs.readFileSync(path.join(NARRATION, `scene${n}.txt`), "utf8").trim();
  const stamp = (seconds) => {
    const h = String(Math.floor(seconds / 3600)).padStart(2, "0");
    const m = String(Math.floor((seconds % 3600) / 60)).padStart(2, "0");
    const s = String(Math.floor(seconds % 60)).padStart(2, "0");
    return `${h}:${m}:${s},000`;
  };
  srt.push(`${srt.length + 1}\n${stamp(timeline)} --> ${stamp(timeline + audioLength)}\n${text}\n`);
  timeline += audioLength;

  clips.push(clip);
  console.log(`scene${n}: video ${videoLength.toFixed(1)}s + audio ${audioLength.toFixed(1)}s`);
}

const listFile = path.join(SCENES, "list.txt");
fs.writeFileSync(listFile, clips.map((clip) => `file '${clip.replace(/'/g, "'\\''")}'`).join("\n"), "utf8");
run(["-y", "-f", "concat", "-safe", "0", "-i", listFile, "-c", "copy", FINAL]);

fs.writeFileSync(path.join(OUT, "handoff-demo-3min.srt"), srt.join("\n"), "utf8");
console.log(
  JSON.stringify(
    {
      video: FINAL,
      duration: probeSeconds(FINAL),
      captions: path.join(OUT, "handoff-demo-3min.srt"),
      narrationSeconds: timeline,
    },
    null,
    2,
  ),
);
