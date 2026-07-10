// Prototype/tuning harness: run the analyzer on the real decoded PCM and
// compare against the architect's ground truth (~84 BPM, 336 beats).
import { readFileSync } from "node:fs";
import { analyze } from "../../src/lib/mv/analyze.ts";

const path = process.argv[2] ?? "/home/user/trip-planner/.tools/song.f32";
const buf = readFileSync(path);
const pcm = new Float32Array(buf.buffer, buf.byteOffset, Math.floor(buf.byteLength / 4));
const SR = 22050;

const t0 = Date.now();
const map = analyze(pcm, SR);
const ms = Date.now() - t0;

console.log("duration:", map.durationSec, "s");
console.log("bpm:", map.bpm);
console.log("beats:", map.beats.length, "(ground truth ~336)");
console.log("first 8 beats:", map.beats.slice(0, 8));
console.log("mean beat gap:", (map.beats.at(-1)! - map.beats[0]) / (map.beats.length - 1));
console.log("sections:", map.sections.length);
for (const s of map.sections) {
  const bar = "#".repeat(Math.round(s.energy * 20));
  console.log(
    `  §${s.index}  ${s.startSec.toFixed(1)}s–${s.endSec.toFixed(1)}s  beats ${s.startBeat}-${s.endBeat}  energy ${s.energy.toFixed(2)} ${bar}`,
  );
}
console.log("hash:", map.hash, `(analysis ${ms}ms)`);

// Determinism gate: run twice, compare hash.
const map2 = analyze(pcm, SR);
console.log("determinism:", map.hash === map2.hash ? "PASS (identical)" : "FAIL");
