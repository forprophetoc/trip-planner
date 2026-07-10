// Stage 3 — timeline plan (map assets onto the beat grid).
//
// Guarantees (asserted by validateTimeline):
//   * shots tile [0, durationSec] with no gap or overlap beyond one frame
//   * every performance clip starts exactly on its locked second (±1 frame)
//   * every shot references a real asset and has a treatment
// Deterministic: same (assets, audiomap, spec) -> same timeline.

import type { AudioMap, Asset, RenderSpec, Shot, Timeline } from "./types";

/** Default hold for a performance *still* (no intrinsic duration): 2 bars. */
function perfStillHold(period: number): number {
  return period * 8;
}

/** Shot length in beats, driven by section energy (busier section = faster cuts). */
function paceBeats(energy: number): number {
  if (energy < 0.4) return 8;
  if (energy < 0.7) return 6;
  return 4;
}

interface Block {
  start: number;
  end: number;
  assetIndex: number;
  locked: boolean;
}

function sectionEnergyAt(map: AudioMap, t: number): number {
  for (const s of map.sections) if (t >= s.startSec && t < s.endSec) return s.energy;
  return map.sections.at(-1)?.energy ?? 0.5;
}

function sectionIndexAt(map: AudioMap, t: number): number {
  for (const s of map.sections) if (t >= s.startSec && t < s.endSec) return s.index;
  return map.sections.length - 1;
}

export function buildTimeline(
  assets: Asset[],
  map: AudioMap,
  spec: RenderSpec,
): Timeline {
  const notes: string[] = [];
  const dur = map.durationSec;
  const beats = map.beats;
  const period =
    beats.length > 1 ? (beats.at(-1)! - beats[0]) / (beats.length - 1) : 0.7;
  const frame = 1 / spec.fps;

  // --- 1. Performance blocks locked to their second ----------------------
  const perf = assets
    .map((a, i) => ({ a, i }))
    .filter(({ a }) => a.role === "performance" && a.lockSec !== undefined)
    .sort((x, y) => (x.a.lockSec! - y.a.lockSec!));

  const perfBlocks: Block[] = [];
  for (let k = 0; k < perf.length; k++) {
    const { a, i } = perf[k];
    const start = Math.max(0, Math.min(a.lockSec!, dur));
    const natural = a.durationSec ?? perfStillHold(period);
    let end = Math.min(start + natural, dur);
    // Don't run past the next performance lock.
    const nextLock = perf[k + 1]?.a.lockSec;
    if (nextLock !== undefined && end > nextLock) {
      end = nextLock;
      notes.push(
        `Trimmed performance "${a.name}" so it ends where "${perf[k + 1].a.name}" locks (${nextLock}s).`,
      );
    }
    if (end - start < frame) {
      notes.push(`Skipped performance "${a.name}" — no room before the next lock.`);
      continue;
    }
    perfBlocks.push({ start, end, assetIndex: i, locked: true });
  }

  // --- 2. Filler pool (b-roll + stills) ----------------------------------
  const fillers = assets
    .map((a, i) => ({ a, i }))
    .filter(({ a }) => a.role !== "performance");
  const pool = fillers.length ? fillers : assets.map((a, i) => ({ a, i }));
  if (!fillers.length && assets.length) {
    notes.push("No dedicated b-roll — reusing all assets (including performance clips) to fill gaps.");
  }

  // --- 3. Walk the whole song, emitting shots ----------------------------
  const shots: Shot[] = [];
  const useCount = new Map<number, number>();
  let poolCursor = 0;
  let lastAsset = -1;

  const nextFiller = (): number => {
    if (pool.length === 0) return -1;
    // round-robin, avoid immediate repeat when possible
    let pick = pool[poolCursor % pool.length].i;
    if (pick === lastAsset && pool.length > 1) {
      poolCursor++;
      pick = pool[poolCursor % pool.length].i;
    }
    poolCursor++;
    lastAsset = pick;
    useCount.set(pick, (useCount.get(pick) ?? 0) + 1);
    return pick;
  };

  const boundarySet = new Set(map.sections.map((s) => Number(s.startSec.toFixed(3))));
  const isBoundary = (t: number) => {
    for (const b of boundarySet) if (Math.abs(b - t) <= period * 0.5) return true;
    return false;
  };

  let cursor = 0;
  let pIdx = 0;
  while (cursor < dur - frame) {
    const nextPerf = perfBlocks[pIdx];
    if (nextPerf && cursor >= nextPerf.start - frame) {
      // Emit the performance block as a single locked shot.
      shots.push({
        index: shots.length,
        startSec: round(nextPerf.start),
        endSec: round(nextPerf.end),
        assetIndex: nextPerf.assetIndex,
        treatment: assets[nextPerf.assetIndex].kind === "still" ? "kenburns" : "clip",
        sourceInSec: 0,
        crossfadeIn: isBoundary(nextPerf.start) || shots.length > 0,
        section: sectionIndexAt(map, nextPerf.start),
        locked: true,
      });
      useCount.set(nextPerf.assetIndex, (useCount.get(nextPerf.assetIndex) ?? 0) + 1);
      cursor = nextPerf.end;
      pIdx++;
      continue;
    }

    // Fill up to the next performance start (or song end) with beat-cut shots.
    const gapEnd = nextPerf ? nextPerf.start : dur;
    fillGap(cursor, gapEnd);
    cursor = gapEnd;
  }

  function fillGap(g0: number, g1: number) {
    if (g1 - g0 < frame) return;
    // Beat times strictly inside the gap, plus the gap edges.
    const inner = beats.filter((t) => t > g0 + frame && t < g1 - frame);
    const cutTimes = [g0, ...inner, g1];
    let segStart = g0;
    let beatsSinceCut = 0;
    for (let k = 1; k < cutTimes.length; k++) {
      const t = cutTimes[k];
      beatsSinceCut++;
      const energy = sectionEnergyAt(map, segStart);
      const wantCut =
        k === cutTimes.length - 1 || // always cut at gap end
        isBoundary(t) || // cut on section change
        beatsSinceCut >= paceBeats(energy);
      if (!wantCut) continue;
      emitFillerShot(segStart, t);
      segStart = t;
      beatsSinceCut = 0;
    }
  }

  function emitFillerShot(s: number, e: number) {
    if (e - s < frame) return;
    const assetIndex = nextFiller();
    if (assetIndex < 0) return;
    const asset = assets[assetIndex];
    let sourceInSec = 0;
    if (asset.kind === "clip" && asset.durationSec) {
      // If the clip is longer than the shot, vary the in-point across reuses.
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
      locked: false,
    });
  }

  // --- 3b. Merge sub-threshold shots so there are no <0.75s flashes ------
  const MIN_SHOT = 0.75;
  const merged: Shot[] = [];
  for (const s of shots) {
    const dur2 = s.endSec - s.startSec;
    if (dur2 < MIN_SHOT && !s.locked && merged.length > 0) {
      merged[merged.length - 1].endSec = s.endSec; // absorb into previous
      continue;
    }
    if (dur2 < MIN_SHOT && !s.locked && merged.length === 0) {
      // first shot is tiny: keep it but it will be extended by the next merge
    }
    merged.push({ ...s });
  }
  // Second pass: a tiny leading shot absorbs its successor's start.
  if (merged.length > 1 && merged[0].endSec - merged[0].startSec < MIN_SHOT && !merged[0].locked) {
    merged[1].startSec = merged[0].startSec;
    merged.shift();
  }
  merged.forEach((s, i) => (s.index = i));
  shots.length = 0;
  shots.push(...merged);

  // --- 4. Re-use escalation (Iron Rule: no silent looping) ---------------
  if (pool.length > 0) {
    const avg = shots.length / pool.length;
    const overused = [...useCount.entries()].filter(([, c]) => c > Math.max(2, avg * 2));
    for (const [ai, c] of overused) {
      notes.push(
        `ESCALATE: asset "${assets[ai].name}" is used ${c}× (pool of ${pool.length} can't cover ${shots.length} shots without heavy reuse). Add more b-roll for variety.`,
      );
    }
  }

  return {
    durationSec: dur,
    fps: spec.fps,
    width: spec.width,
    height: spec.height,
    shots,
    notes,
  };
}

function round(x: number): number {
  return Number(x.toFixed(3));
}

export interface TimelineIssue {
  kind: "gap" | "overlap" | "lock" | "empty" | "asset";
  detail: string;
}

/** Assert the coverage + lock invariants. Returns [] when the timeline is valid. */
export function validateTimeline(
  timeline: Timeline,
  assets: Asset[],
): TimelineIssue[] {
  const issues: TimelineIssue[] = [];
  const frame = 1 / timeline.fps;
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
    if (i > 0) {
      const prev = shots[i - 1];
      const delta = s.startSec - prev.endSec;
      if (delta > frame) {
        issues.push({
          kind: "gap",
          detail: `gap ${delta.toFixed(3)}s between shot ${i - 1} and ${i} (${prev.endSec}s -> ${s.startSec}s)`,
        });
      }
      if (delta < -frame) {
        issues.push({
          kind: "overlap",
          detail: `overlap ${(-delta).toFixed(3)}s between shot ${i - 1} and ${i}`,
        });
      }
    }
    if (s.locked) {
      const a = assets[s.assetIndex];
      if (a?.lockSec !== undefined && Math.abs(a.lockSec - s.startSec) > frame) {
        issues.push({
          kind: "lock",
          detail: `performance "${a.name}" starts at ${s.startSec}s but is locked to ${a.lockSec}s`,
        });
      }
    }
  }
  const end = shots.at(-1)!.endSec;
  if (Math.abs(end - timeline.durationSec) > frame) {
    issues.push({
      kind: "gap",
      detail: `timeline ends at ${end}s, song is ${timeline.durationSec}s`,
    });
  }
  return issues;
}
