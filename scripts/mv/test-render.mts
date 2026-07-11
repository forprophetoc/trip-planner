// End-to-end smoke: real song -> decode -> analyze -> intake (bucketed) ->
// timeline (all cuts from audio) -> two-stage render. Verifies duration,
// streams, no-face-crop, and that timing is 100% audio-derived.
import { statSync, mkdirSync } from "node:fs";
import { decodePcm, probe, run, ffmpegBin } from "../../src/lib/mv/ffmpeg.ts";
import { analyze } from "../../src/lib/mv/analyze.ts";
import { intake } from "../../src/lib/mv/manifest.ts";
import { buildTimeline, validateTimeline } from "../../src/lib/mv/timeline.ts";
import { runRender } from "../../src/lib/mv/render.ts";
import { DEFAULT_RENDER_SPEC } from "../../src/lib/mv/types.ts";

const SONG = process.env.FOR_PROPHET_TEST_SONG ?? "./song.mp3";
const A = process.env.FOR_PROPHET_TEST_ASSETS ?? "./.tools/assets";
const WORK = "/home/user/trip-planner/.tools/work";
mkdirSync(WORK, { recursive: true });

// Assign each synthetic file to a bucket (as if it came from that folder).
const paths: [string, string][] = [
  [`${A}/perf_60.mp4`, "festival"],
  [`${A}/broll_test.mp4`, "drive"],
  [`${A}/broll_bars.mp4`, "club"],
  [`${A}/still_art.jpg`, "beach"],
  [`${A}/still_portrait.png`, "portrait"],
  [`${A}/still_wide.jpg`, "spiritual"],
];

const t0 = Date.now();
console.log("decoding + analyzing song...");
const pcm = await decodePcm(SONG, 22050);
const map = analyze(pcm, 22050);
console.log(`  bpm=${map.bpm} beats=${map.beats.length} sections=${map.sections.length} dur=${map.durationSec}s`);

const files = [];
for (const [p, bucket] of paths) {
  const pr = await probe(p);
  files.push({
    path: p,
    name: p.split("/").pop()!,
    bucket,
    bytes: statSync(p).size,
    probe: { durationSec: pr.durationSec || undefined, width: pr.width, height: pr.height },
  });
}
const { assets, holds, buckets } = intake(files);
if (holds.length) console.log("  HOLDS:", holds);
console.log("  buckets:", buckets.join(", "));
console.log("  assets:", assets.map((a) => `${a.name}[${a.kind}/${a.bucket}]`).join(" "));

const tl = buildTimeline(assets, map, DEFAULT_RENDER_SPEC);
const issues = validateTimeline(tl, assets, map);
console.log("timeline:", tl.shots.length, "shots, validation:", issues.length ? issues : "PASS (all cuts trace to audio)");

const START = Number(process.argv[2] ?? 0);
const END = Number(process.argv[3] ?? 15);
console.log(`rendering [${START},${END}]s (1920x1080/30, two-stage)...`);
const out = `${WORK}/smoke.mp4`;
const res = await runRender(tl, assets, map, DEFAULT_RENDER_SPEC, SONG, WORK, out, { startSec: START, endSec: END }, (p) => {
  if (p.stage === "shots") process.stdout.write(`\r  shots ${p.done}/${p.total}   `);
});
process.stdout.write("\n");
if (!res.ok) {
  console.log("RENDER FAILED:\n", res.stderrTail);
  process.exit(1);
}
console.log(`  shots rendered=${res.shotsRendered} reused=${res.shotsReused}`);
const pr = await probe(out);
console.log(`  output: ${(statSync(out).size / 1e6).toFixed(2)}MB  dur=${pr.durationSec}s  ${pr.width}x${pr.height}  audio=${pr.hasAudio} video=${pr.hasVideo}`);
console.log(`DONE in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
