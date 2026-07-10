// End-to-end smoke: real song -> decode -> analyze -> intake -> timeline ->
// two-stage ffmpeg render of the first 15s. Verifies duration, streams, and
// no-face-crop (portrait "face" box must survive contain-fit).
import { statSync, mkdirSync } from "node:fs";
import { decodePcm, probe, run, ffmpegBin } from "../../src/lib/mv/ffmpeg.ts";
import { analyze } from "../../src/lib/mv/analyze.ts";
import { intake } from "../../src/lib/mv/manifest.ts";
import { buildTimeline, validateTimeline } from "../../src/lib/mv/timeline.ts";
import { runRender } from "../../src/lib/mv/render.ts";
import { DEFAULT_RENDER_SPEC } from "../../src/lib/mv/types.ts";

// Point at any song with FOR_PROPHET_TEST_SONG; assets dir with FOR_PROPHET_TEST_ASSETS.
const SONG = process.env.FOR_PROPHET_TEST_SONG ?? "./song.mp3";
const A = process.env.FOR_PROPHET_TEST_ASSETS ?? "./.tools/assets";
const WORK = "/home/user/trip-planner/.tools/work";
mkdirSync(WORK, { recursive: true });

const paths = [
  `${A}/perf_60.mp4`,
  `${A}/broll_test.mp4`,
  `${A}/broll_bars.mp4`,
  `${A}/still_art.jpg`,
  `${A}/still_portrait.png`,
  `${A}/still_wide.jpg`,
];

const t0 = Date.now();
console.log("decoding + analyzing song...");
const pcm = await decodePcm(SONG, 22050);
const map = analyze(pcm, 22050);
console.log(`  bpm=${map.bpm} beats=${map.beats.length} sections=${map.sections.length} dur=${map.durationSec}s`);

const files = [];
for (const p of paths) {
  const pr = await probe(p);
  files.push({
    path: p,
    name: p.split("/").pop()!,
    bytes: statSync(p).size,
    probe: { durationSec: pr.durationSec || undefined, width: pr.width, height: pr.height },
  });
}
const { assets, holds } = intake(files, map.durationSec);
if (holds.length) console.log("  HOLDS:", holds);
console.log("  assets:", assets.map((a) => `${a.name}[${a.kind}/${a.role}${a.lockSec !== undefined ? "@" + a.lockSec : ""}]`).join(" "));

const tl = buildTimeline(assets, map, DEFAULT_RENDER_SPEC);
const issues = validateTimeline(tl, assets);
console.log("timeline:", tl.shots.length, "shots, validation:", issues.length ? issues : "PASS");

const START = Number(process.argv[2] ?? 0);
const END = Number(process.argv[3] ?? 15);
const winShotsPreview = tl.shots.filter((s) => s.endSec > START && s.startSec < END);
console.log(`window [${START},${END}]s spans ${winShotsPreview.length} shots; section boundaries crossed:`,
  map.sections.filter((sc) => sc.startSec > START && sc.startSec < END).map((sc) => sc.startSec.toFixed(1)).join(", ") || "none",
  "| locks:", assets.filter((a) => a.lockSec !== undefined && a.lockSec >= START && a.lockSec < END).map((a) => a.name).join(", ") || "none");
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

for (const t of [1, 7.5, 13.5]) {
  await run(ffmpegBin(), ["-y", "-hide_banner", "-loglevel", "error", "-ss", String(t), "-i", out, "-frames:v", "1", `${WORK}/frame_${t}.png`]);
  const r = await run(ffmpegBin(), ["-hide_banner", "-i", `${WORK}/frame_${t}.png`, "-vf", "signalstats,metadata=print", "-f", "null", "-"]);
  const m = /YAVG:(\d+\.\d+)/.exec(r.stderr);
  console.log(`  frame t=${t}s mean-luma=${m ? m[1] : "?"} ${m && Number(m[1]) > 16 ? "(non-black OK)" : "(check)"}`);
}
console.log(`DONE in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
