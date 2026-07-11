// Assemble a real project: a folder of shots + a song -> analyse -> timeline ->
// render a window. Usage: run-project <shotsDir> <song> <outDir> [start] [end]
import { readdirSync, statSync, mkdirSync } from "node:fs";
import { join, basename } from "node:path";
import { decodePcm, probe } from "../../src/lib/mv/ffmpeg.ts";
import { analyze } from "../../src/lib/mv/analyze.ts";
import { intake } from "../../src/lib/mv/manifest.ts";
import { buildTimeline, validateTimeline } from "../../src/lib/mv/timeline.ts";
import { runRender } from "../../src/lib/mv/render.ts";
import { DEFAULT_RENDER_SPEC } from "../../src/lib/mv/types.ts";

const shotsDir = process.argv[2];
const song = process.argv[3];
const outDir = process.argv[4];
const start = Number(process.argv[5] ?? 0);
const end = process.argv[6] ? Number(process.argv[6]) : undefined;
mkdirSync(outDir, { recursive: true });

const MEDIA = /\.(jpe?g|png|webp|gif|bmp|tiff?|heic|avif|mp4|mov|m4v|webm|mkv|avi)$/i;
const bucket = basename(shotsDir);

console.log("decode + analyze...");
const pcm = await decodePcm(song, 22050);
const map = analyze(pcm, 22050);
console.log(`  ${map.bpm} BPM · ${map.beats.length} beats · ${map.sections.length} sections · ${map.durationSec}s`);

const files = [];
for (const name of readdirSync(shotsDir).filter((n) => MEDIA.test(n)).sort()) {
  const path = join(shotsDir, name);
  const pr = await probe(path);
  files.push({ path, name, bucket, bytes: statSync(path).size, probe: { durationSec: pr.durationSec || undefined, width: pr.width, height: pr.height } });
}
const { assets, holds } = intake(files);
if (holds.length) console.log("  HOLDS:", holds);
console.log(`  ${assets.length} assets (bucket: ${bucket})`);

const tl = buildTimeline(assets, map, DEFAULT_RENDER_SPEC);
const issues = validateTimeline(tl, assets, map);
console.log(`  timeline: ${tl.shots.length} shots · validation: ${issues.length ? JSON.stringify(issues) : "PASS"}`);
if (tl.notes.length) tl.notes.forEach((n) => console.log("   note:", n));

const win = { startSec: start, endSec: end ?? map.durationSec };
const out = join(outDir, `render_${win.startSec}-${Math.round(win.endSec)}.mp4`);
console.log(`render [${win.startSec},${Math.round(win.endSec)}]s -> ${out}`);
const res = await runRender(tl, assets, map, DEFAULT_RENDER_SPEC, song, outDir, out, win, (p) => {
  if (p.stage === "shots") process.stdout.write(`\r  shots ${p.done}/${p.total}   `);
});
process.stdout.write("\n");
if (!res.ok) { console.log("FAILED:\n", res.stderrTail); process.exit(1); }
const pr = await probe(out);
console.log(`  done: ${(statSync(out).size / 1e6).toFixed(1)}MB · ${pr.durationSec}s · ${pr.width}x${pr.height} · rendered=${res.shotsRendered} reused=${res.shotsReused}`);
console.log("OUT:", out);
