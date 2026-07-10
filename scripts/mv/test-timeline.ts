// Verify manifest + timeline on the real audiomap with bucketed synthetic
// assets. Asserts full coverage, beat-traceable cuts, and ZERO user times.
import { readFileSync } from "node:fs";
import { analyze } from "../../src/lib/mv/analyze.ts";
import { intake } from "../../src/lib/mv/manifest.ts";
import { buildTimeline, validateTimeline } from "../../src/lib/mv/timeline.ts";
import { DEFAULT_RENDER_SPEC } from "../../src/lib/mv/types.ts";

const buf = readFileSync(process.env.FOR_PROPHET_TEST_PCM ?? "./.tools/song.f32");
const pcm = new Float32Array(buf.buffer, buf.byteOffset, Math.floor(buf.byteLength / 4));
const map = analyze(pcm, 22050);

// Bucketed folders (no timestamps anywhere).
const mk = (name: string, bucket: string, clip = false) => ({
  name,
  path: `/x/${bucket}/${name}`,
  bucket,
  bytes: 1000,
  probe: clip ? { durationSec: 8, width: 1920, height: 1080 } : { width: 1600, height: 900 },
});
const files = [
  mk("d1.mp4", "drive", true),
  mk("d2.mp4", "drive", true),
  mk("f1.mp4", "festival", true),
  mk("f2.mp4", "festival", true),
  mk("club1.mp4", "club", true),
  mk("crowd1.jpg", "crowd"),
  mk("bon1.jpg", "bonfire"),
  mk("beach1.jpg", "beach"),
  mk("por1.jpg", "portrait"),
  mk("spir1.jpg", "spiritual"),
  mk("notes.txt", "misc"),
  { name: "empty.jpg", path: "/x/beach/empty.jpg", bucket: "beach", bytes: 0 },
];

const res = intake(files);
console.log("assets:", res.assets.length, "| buckets:", res.buckets.join(", "));
console.log("skipped:", res.skipped.map((s) => s.name), "| holds:", res.holds);

const tl = buildTimeline(res.assets, map, DEFAULT_RENDER_SPEC);
console.log("shots:", tl.shots.length);
const issues = validateTimeline(tl, res.assets, map);
console.log("VALIDATION:", issues.length === 0 ? "PASS (tiles 0..dur, every cut traces to a beat, no user times)" : issues);

// Show the edit arc: which buckets appear in low vs high energy sections.
for (const sec of map.sections) {
  const inSec = tl.shots.filter((s) => s.section === sec.index);
  const bucketMix = [...new Set(inSec.map((s) => res.assets[s.assetIndex].bucket))];
  console.log(`  §${sec.index} energy ${sec.energy.toFixed(2)} → buckets: ${bucketMix.join(", ")}`);
}

// Structural proof: no asset or shot carries a user time / perf / lock field.
const leak = JSON.stringify({ assets: res.assets, shots: tl.shots }).match(/lock|perf|timestamp/i);
console.log("no-user-time check:", leak ? `FAIL (${leak[0]})` : "PASS (no lock/perf/timestamp fields)");

const tl2 = buildTimeline(res.assets, map, DEFAULT_RENDER_SPEC);
console.log("determinism:", JSON.stringify(tl) === JSON.stringify(tl2) ? "PASS" : "FAIL");
