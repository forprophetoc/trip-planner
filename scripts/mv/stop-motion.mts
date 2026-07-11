// Stop-motion cut: hard snap to a new still on every beat (or every N beats),
// no Ken Burns, no crossfades, full-frame. Same assets + audio, staccato feel.
// Usage: stop-motion <shotsDir> <song> <outDir> [start] [end] [beatStep]
import { readdirSync, statSync, mkdirSync } from "node:fs";
import { join, basename } from "node:path";
import { decodePcm, probe } from "../../src/lib/mv/ffmpeg.ts";
import { analyze } from "../../src/lib/mv/analyze.ts";
import { intake } from "../../src/lib/mv/manifest.ts";
import { validateTimeline } from "../../src/lib/mv/timeline.ts";
import { runRender } from "../../src/lib/mv/render.ts";
import type { Shot, Timeline, RenderSpec } from "../../src/lib/mv/types.ts";

const shotsDir = process.argv[2];
const song = process.argv[3];
const outDir = process.argv[4];
const start = Number(process.argv[5] ?? 0);
const end = process.argv[6] ? Number(process.argv[6]) : undefined;
const beatStep = Number(process.argv[7] ?? 1); // 1 = cut every beat
mkdirSync(outDir, { recursive: true });

// Stop-motion look: no zoom, no pulse, no crossfade, no letterbox, light grain.
const SPEC: RenderSpec = {
  width: 1920, height: 1080, fps: 30,
  letterbox: false, grain: 0.25, crossfadeSec: 0, kenBurnsZoom: 1.0, pulse: 0,
};

const MEDIA = /\.(jpe?g|png|webp|gif|bmp|tiff?|heic|avif|mp4|mov|m4v|webm|mkv|avi)$/i;
const bucket = basename(shotsDir);

console.log("decode + analyze...");
const pcm = await decodePcm(song, 22050);
const map = analyze(pcm, 22050);
console.log(`  ${map.bpm} BPM · ${map.beats.length} beats · ${map.durationSec}s`);

const files = [];
for (const name of readdirSync(shotsDir).filter((n) => MEDIA.test(n)).sort()) {
  const path = join(shotsDir, name);
  const pr = await probe(path);
  files.push({ path, name, bucket, bytes: statSync(path).size, probe: { durationSec: pr.durationSec || undefined, width: pr.width, height: pr.height } });
}
const { assets } = intake(files);
console.log(`  ${assets.length} assets`);

// Build a stop-motion timeline: a cut at every (beatStep) beat, hard snaps only.
const dur = map.durationSec;
const cuts = [0, ...map.beats.filter((_, i) => i % beatStep === 0 && map.beats[i] > 0.05), dur]
  .filter((v, i, a) => i === 0 || v - a[i - 1] > 0.05);
const sectionAt = (t: number) => map.sections.find((s) => t >= s.startSec && t < s.endSec)?.index ?? map.sections.length - 1;
const shots: Shot[] = [];
let last = -1;
for (let i = 0; i < cuts.length - 1; i++) {
  let ai = i % assets.length;
  if (ai === last && assets.length > 1) ai = (ai + 1) % assets.length;
  last = ai;
  shots.push({
    index: i,
    startSec: Number(cuts[i].toFixed(3)),
    endSec: Number(cuts[i + 1].toFixed(3)),
    assetIndex: ai,
    treatment: assets[ai].kind === "still" ? "kenburns" : "clip",
    sourceInSec: 0,
    crossfadeIn: false, // hard snaps only
    section: sectionAt(cuts[i]),
  });
}
const timeline: Timeline = { durationSec: dur, fps: SPEC.fps, width: SPEC.width, height: SPEC.height, shots, notes: [] };
const issues = validateTimeline(timeline, assets, map);
console.log(`  stop-motion timeline: ${shots.length} shots (every ${beatStep} beat) · validation: ${issues.length ? JSON.stringify(issues.slice(0, 3)) : "PASS"}`);

const win = { startSec: start, endSec: end ?? dur };
const out = join(outDir, `stopmotion_${win.startSec}-${Math.round(win.endSec)}.mp4`);
console.log(`render [${win.startSec},${Math.round(win.endSec)}]s -> ${out}`);
const res = await runRender(timeline, assets, map, SPEC, song, outDir, out, win, (p) => {
  if (p.stage === "shots") process.stdout.write(`\r  shots ${p.done}/${p.total}   `);
});
process.stdout.write("\n");
if (!res.ok) { console.log("FAILED:\n", res.stderrTail); process.exit(1); }
const pr = await probe(out);
console.log(`  done: ${(statSync(out).size / 1e6).toFixed(1)}MB · ${pr.durationSec}s · ${pr.width}x${pr.height}`);
console.log("OUT:", out);
