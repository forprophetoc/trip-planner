// Verify manifest + timeline on the real audiomap with synthetic assets.
import { readFileSync } from "node:fs";
import { analyze } from "../../src/lib/mv/analyze.ts";
import { intake } from "../../src/lib/mv/manifest.ts";
import { buildTimeline, validateTimeline } from "../../src/lib/mv/timeline.ts";
import { DEFAULT_RENDER_SPEC } from "../../src/lib/mv/types.ts";

const buf = readFileSync(process.env.FOR_PROPHET_TEST_PCM ?? "./.tools/song.f32");
const pcm = new Float32Array(buf.buffer, buf.byteOffset, Math.floor(buf.byteLength / 4));
const map = analyze(pcm, 22050);

// Synthetic upload folder: 2 performance clips, 3 b-roll clips, 4 stills.
const files = [
  { name: "perf_45.mp4", path: "/x/perf_45.mp4", bytes: 1000, probe: { durationSec: 12, width: 1920, height: 1080 } },
  { name: "perf_150.mp4", path: "/x/perf_150.mp4", bytes: 1000, probe: { durationSec: 18, width: 1920, height: 1080 } },
  { name: "broll_road.mp4", path: "/x/broll_road.mp4", bytes: 1000, probe: { durationSec: 8, width: 1920, height: 1080 } },
  { name: "broll_sea.mp4", path: "/x/broll_sea.mp4", bytes: 1000, probe: { durationSec: 6, width: 1920, height: 1080 } },
  { name: "broll_palms.mp4", path: "/x/broll_palms.mp4", bytes: 1000, probe: { durationSec: 5, width: 1280, height: 720 } },
  { name: "still_a.jpg", path: "/x/still_a.jpg", bytes: 1000, probe: { width: 1600, height: 900 } },
  { name: "still_b.png", path: "/x/still_b.png", bytes: 1000, probe: { width: 1200, height: 1600 } },
  { name: "still_c.jpg", path: "/x/still_c.jpg", bytes: 1000, probe: { width: 2000, height: 1333 } },
  { name: "still_d.webp", path: "/x/still_d.webp", bytes: 1000, probe: { width: 1080, height: 1080 } },
  { name: "notes.txt", path: "/x/notes.txt", bytes: 10 },
  { name: "empty.jpg", path: "/x/empty.jpg", bytes: 0 },
];

const res = intake(files, map.durationSec);
console.log("assets:", res.assets.length, "| skipped:", res.skipped.map((s) => s.name), "| holds:", res.holds);

const tl = buildTimeline(res.assets, map, DEFAULT_RENDER_SPEC);
console.log("shots:", tl.shots.length);
const issues = validateTimeline(tl, res.assets);
console.log("VALIDATION:", issues.length === 0 ? "PASS (tiles 0..dur, locks exact)" : issues);

// Show the locked performance shots.
for (const s of tl.shots.filter((s) => s.locked)) {
  console.log(`  LOCK  ${res.assets[s.assetIndex].name} @ ${s.startSec}s (lock ${res.assets[s.assetIndex].lockSec}s) -> ${s.endSec}s`);
}
// Show first 12 shots.
console.log("first 12 shots:");
for (const s of tl.shots.slice(0, 12)) {
  console.log(
    `  #${s.index} ${s.startSec.toFixed(2)}-${s.endSec.toFixed(2)}s ${(s.endSec - s.startSec).toFixed(2)}s ${res.assets[s.assetIndex].name} [${s.treatment}]${s.crossfadeIn ? " xfade" : ""}`,
  );
}
console.log("notes:");
tl.notes.forEach((n) => console.log("  -", n));

// Determinism.
const tl2 = buildTimeline(res.assets, map, DEFAULT_RENDER_SPEC);
console.log("determinism:", JSON.stringify(tl) === JSON.stringify(tl2) ? "PASS" : "FAIL");
