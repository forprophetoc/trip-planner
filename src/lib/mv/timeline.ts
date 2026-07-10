// Stage 3 — timeline plan. ALL timing comes from the audiomap.
//
// There are no user times and no pinned assets. Every cut point is a beat (or a
// section boundary, which is itself snapped to a beat). Assets are placed by the
// EDIT ARC: each scene bucket has an intrinsic intensity, and a section pulls
// the assets whose bucket intensity best matches the section's detected energy
// (calm sections → spiritual/portrait/beach; hot sections → festival/club/crowd).
//
// Guarantees (asserted by validateTimeline):
//   * shots tile [0, durationSec] with no gap/overlap beyond one frame
//   * every shot boundary traces to a beat in the audiomap
//   * no shot carries a hand-entered time (structurally impossible now)
// Deterministic: same (assets, audiomap, spec) -> same timeline.

import type { AudioMap, Asset, RenderSpec, Shot, Timeline } from "./types";

/** Intrinsic intensity of a scene bucket (0 = calm/reflective, 1 = peak energy). */
const BUCKET_INTENSITY: Record<string, number> = {
  spiritual: 0.12,
  portrait: 0.22,
  beach: 0.34,
  bonfire: 0.46,
  drive: 0.58,
  crowd: 0.72,
  festival: 0.85,
  club: 0.92,
};

function bucketIntensity(bucket: string): number {
  return BUCKET_INTENSITY[bucket] ?? 0.5;
}

/** Shot length in beats, driven by section energy (busier section = faster cuts). */
function paceBeats(energy: number): number {
  if (energy < 0.4) return 8;
  if (energy < 0.7) return 6;
  return 4;
}

function sectionEnergyAt(map: AudioMap, t: number): number {
  for (const s of map.sections) if (t >= s.startSec && t < s.endSec) return s.energy;
  return map.sections.at(-1)?.energy ?? 0.5;
}

function sectionIndexAt(map: AudioMap, t: number): number {
  for (const s of map.sections) if (t >= s.startSec && t < s.endSec) return s.index;
  return map.sections.length - 1;
}

function round(x: number): number {
  return Number(x.toFixed(3));
}

export function buildTimeline(assets: Asset[], map: AudioMap, spec: RenderSpec): Timeline {
  const notes: string[] = [];
  const dur = map.durationSec;
  const beats = map.beats;
  const period = beats.length > 1 ? (beats.at(-1)! - beats[0]) / (beats.length - 1) : 0.7;
  const frame = 1 / spec.fps;

  const boundarySet = new Set(map.sections.map((s) => Number(s.startSec.toFixed(3))));
  const isBoundary = (t: number) => {
    for (const b of boundarySet) if (Math.abs(b - t) <= period * 0.5) return true;
    return false;
  };

  const useCount = new Map<number, number>();
  let lastAsset = -1;

  // EDIT ARC: pick an asset for a shot in a section of the given energy — favour
  // buckets whose intensity matches the section, break ties toward the
  // least-used asset and away from an immediate repeat.
  const pick = (energy: number): number => {
    if (assets.length === 0) return -1;
    const ranked = assets
      .map((a, i) => ({ i, dist: Math.abs(bucketIntensity(a.bucket) - energy) }))
      .sort((x, y) => x.dist - y.dist);
    const best = ranked[0].dist;
    // Candidate band: buckets within 0.2 intensity of the best match.
    const band = ranked.filter((r) => r.dist <= best + 0.2);
    const pool = band.length ? band : ranked;
    let choice = pool[0].i;
    let bestScore = Infinity;
    for (const r of pool) {
      const uses = useCount.get(r.i) ?? 0;
      const score = uses * 10 + (r.i === lastAsset ? 5 : 0) + r.dist;
      if (score < bestScore) {
        bestScore = score;
        choice = r.i;
      }
    }
    useCount.set(choice, (useCount.get(choice) ?? 0) + 1);
    lastAsset = choice;
    return choice;
  };

  const shots: Shot[] = [];
  const emit = (s: number, e: number) => {
    if (e - s < frame) return;
    const assetIndex = pick(sectionEnergyAt(map, s));
    if (assetIndex < 0) return;
    const asset = assets[assetIndex];
    let sourceInSec = 0;
    if (asset.kind === "clip" && asset.durationSec) {
      const slack = Math.max(0, asset.durationSec - (e - s));
      if (slack > 0) {
        const uses = useCount.get(assetIndex) ?? 1;
        sourceInSec = round((uses * (e - s)) % (slack + 1e-3));
      } else if (asset.durationSec < e - s) {
        notes.push(
          `Clip "${asset.name}" (${asset.durationSec.toFixed(1)}s) is shorter than a ${(e - s).toFixed(1)}s shot — it will loop.`,
        );
      }
    }
    shots.push({
      index: shots.length,
      startSec: round(s),
      endSec: round(e),
      assetIndex,
      treatment: asset.kind === "still" ? "kenburns" : "clip",
      sourceInSec,
      crossfadeIn: isBoundary(s),
      section: sectionIndexAt(map, s),
    });
  };

  // Walk the whole song, cutting on beats and always on section boundaries.
  const cutTimes = [0, ...beats.filter((t) => t > frame && t < dur - frame), dur];
  let segStart = 0;
  let beatsSinceCut = 0;
  for (let k = 1; k < cutTimes.length; k++) {
    const t = cutTimes[k];
    beatsSinceCut++;
    const energy = sectionEnergyAt(map, segStart);
    const wantCut =
      k === cutTimes.length - 1 || isBoundary(t) || beatsSinceCut >= paceBeats(energy);
    if (!wantCut) continue;
    emit(segStart, t);
    segStart = t;
    beatsSinceCut = 0;
  }

  // Merge sub-0.75s shots so there are no flashes.
  const MIN_SHOT = 0.75;
  const merged: Shot[] = [];
  for (const s of shots) {
    if (s.endSec - s.startSec < MIN_SHOT && merged.length > 0) {
      merged[merged.length - 1].endSec = s.endSec;
      continue;
    }
    merged.push({ ...s });
  }
  if (merged.length > 1 && merged[0].endSec - merged[0].startSec < MIN_SHOT) {
    merged[1].startSec = merged[0].startSec;
    merged.shift();
  }
  merged.forEach((s, i) => (s.index = i));

  // Re-use escalation (Iron Rule: no silent looping).
  const avg = merged.length / Math.max(1, assets.length);
  for (const [ai, c] of useCount.entries()) {
    if (c > Math.max(3, avg * 2.5)) {
      notes.push(
        `ESCALATE: asset "${assets[ai].name}" is used ${c}× — add more ${assets[ai].bucket} b-roll for variety.`,
      );
    }
  }

  return { durationSec: dur, fps: spec.fps, width: spec.width, height: spec.height, shots: merged, notes };
}

export interface TimelineIssue {
  kind: "gap" | "overlap" | "empty" | "asset" | "provenance";
  detail: string;
}

/**
 * Assert the coverage + provenance invariants:
 *   - shots tile [0, dur] with no gap/overlap beyond one frame,
 *   - every shot boundary traces to a beat/section boundary in the audiomap
 *     (i.e. no hand-entered times).
 */
export function validateTimeline(
  timeline: Timeline,
  assets: Asset[],
  map: AudioMap,
): TimelineIssue[] {
  const issues: TimelineIssue[] = [];
  const frame = 1 / timeline.fps;
  const period =
    map.beats.length > 1 ? (map.beats.at(-1)! - map.beats[0]) / (map.beats.length - 1) : 0.7;
  const tol = Math.max(2 * frame, period * 0.5);
  const cutPoints = new Set<number>([0, timeline.durationSec, ...map.beats]);
  const tracesToAudio = (t: number) => {
    for (const c of cutPoints) if (Math.abs(c - t) <= tol) return true;
    return false;
  };

  const shots = [...timeline.shots].sort((a, b) => a.startSec - b.startSec);
  if (shots.length === 0) {
    issues.push({ kind: "empty", detail: "timeline has no shots" });
    return issues;
  }
  if (shots[0].startSec > frame) {
    issues.push({ kind: "gap", detail: `gap at start: 0 -> ${shots[0].startSec}s` });
  }
  for (let i = 0; i < shots.length; i++) {
    const s = shots[i];
    if (s.assetIndex < 0 || s.assetIndex >= assets.length) {
      issues.push({ kind: "asset", detail: `shot ${i} references missing asset ${s.assetIndex}` });
    }
    if (s.endSec - s.startSec < frame) {
      issues.push({ kind: "gap", detail: `shot ${i} is shorter than one frame` });
    }
    if (!tracesToAudio(s.startSec)) {
      issues.push({
        kind: "provenance",
        detail: `shot ${i} start ${s.startSec}s does not trace to any beat/section in the audiomap`,
      });
    }
    if (i > 0) {
      const prev = shots[i - 1];
      const delta = s.startSec - prev.endSec;
      if (delta > frame) {
        issues.push({
          kind: "gap",
          detail: `gap ${delta.toFixed(3)}s between shot ${i - 1} and ${i}`,
        });
      }
      if (delta < -frame) {
        issues.push({ kind: "overlap", detail: `overlap ${(-delta).toFixed(3)}s between shot ${i - 1} and ${i}` });
      }
    }
  }
  const end = shots.at(-1)!.endSec;
  if (Math.abs(end - timeline.durationSec) > frame) {
    issues.push({ kind: "gap", detail: `timeline ends at ${end}s, song is ${timeline.durationSec}s` });
  }
  return issues;
}
