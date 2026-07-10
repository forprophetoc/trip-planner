// Stage 4 / Final — render the timeline with ffmpeg (two-stage, resumable).
//
// Stage A: render every shot to a clean intermediate mp4 (blurred-fit contain
//   so faces never crop, Ken Burns + beat pulse on stills, full grade). Each
//   intermediate is cached by a hash of its render params, so re-running a
//   render reuses unchanged shots — that is the resume/determinism gate, and it
//   also avoids a known ffmpeg fragility where xfade truncates when fed a live
//   split/overlay branch. Reading clean files into xfade telescopes correctly.
//
// Stage B: xfade-stitch the intermediates (1-frame dissolve = hard cut on the
//   beat; spec.crossfadeSec on section changes) preserving total duration, then
//   mux the ORIGINAL song (audio-only map, ignoring embedded album art).

import { mkdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import type { Asset, AudioMap, RenderSpec, Shot, Timeline } from "./types";
import { ffmpegBin, run } from "./ffmpeg";

export interface RenderWindow {
  startSec: number;
  endSec: number;
}

export interface WinShot {
  shot: Shot;
  start: number; // window-relative start
  end: number; // window-relative end
  len: number; // solid length in the window
  sourceIn: number; // seek into source clip
  crossfadeIn: boolean;
  songStart: number; // absolute song-time this shot begins (for beat pulse)
}

const frameOf = (spec: RenderSpec) => 1 / spec.fps;
/** Snap a time to the nearest whole frame so durations are exact frame counts. */
const snap = (t: number, fps: number) => Math.round(t * fps) / fps;

/**
 * Select + clip shots to a render window, returning window-relative timing.
 * Boundaries are snapped to whole frames: this keeps rendered intermediate
 * durations exact (== nominal), so the xfade offset chain never drifts past a
 * file's real length, and cuts stay on-beat with no cumulative rounding error.
 */
export function windowShots(
  timeline: Timeline,
  spec: RenderSpec,
  win: RenderWindow,
): WinShot[] {
  const f = frameOf(spec);
  const fps = spec.fps;
  const out: WinShot[] = [];
  for (const shot of timeline.shots) {
    const s = snap(Math.max(shot.startSec, win.startSec), fps);
    const e = snap(Math.min(shot.endSec, win.endSec), fps);
    if (e - s < f) continue;
    const sourceIn = shot.sourceInSec + (s - shot.startSec);
    out.push({
      shot,
      start: Number((s - win.startSec).toFixed(4)),
      end: Number((e - win.startSec).toFixed(4)),
      len: Number((e - s).toFixed(4)),
      sourceIn: Number(Math.max(0, sourceIn).toFixed(4)),
      crossfadeIn: shot.crossfadeIn,
      songStart: Number(s.toFixed(4)),
    });
  }
  return out;
}

/**
 * Overlap duration into the next shot: `crossfadeSec` when the next shot begins
 * a section (a real dissolve), else 0 (a hard cut, stitched with concat). A tiny
 * 1-frame xfade is degenerate in ffmpeg and fails to telescope, so hard cuts use
 * concat instead — which is why hard-cut shots carry no extra tail (D = 0).
 */
export function crossfadeDurations(ws: WinShot[], spec: RenderSpec): number[] {
  const xf = snap(spec.crossfadeSec, spec.fps);
  return ws.map((_, i) =>
    i === ws.length - 1 ? 0 : ws[i + 1].crossfadeIn ? xf : 0,
  );
}

/** Exact whole-frame count for a rendered length. */
export function frameCount(renderedLen: number, spec: RenderSpec): number {
  return Math.max(1, Math.round(renderedLen * spec.fps));
}

function fnv(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}

/** The per-shot filter chain: blurred-fit + (still) Ken Burns/pulse + grade -> [vout]. */
export function shotFilter(
  asset: Asset,
  spec: RenderSpec,
  map: AudioMap,
  renderedLen: number,
  songStart: number,
): string {
  const { width: W, height: H, fps } = spec;
  const bps = map.bpm / 60;
  const beat0 = map.beats.length ? map.beats[0] : 0;
  const off = (songStart - beat0).toFixed(3);

  const bg = `scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},boxblur=24:2,eq=brightness=-0.12:saturation=1.08`;
  const fg = `scale=${W}:${H}:force_original_aspect_ratio=decrease:flags=lanczos`;

  // Final grade shared by all shots.
  const grade: string[] = ["vignette=PI/5"];
  if (spec.grain > 0) grade.push(`noise=alls=${Math.round(spec.grain * 22)}:allf=t+u`);
  if (spec.letterbox) {
    const bar = Math.round((H - W / 2.39) / 2);
    grade.push(
      `drawbox=x=0:y=0:w=${W}:h=${bar}:color=black@1:t=fill`,
      `drawbox=x=0:y=${H - bar}:w=${W}:h=${bar}:color=black@1:t=fill`,
    );
  }
  grade.push("format=yuv420p");
  const gradeStr = grade.join(",");

  if (asset.kind === "still") {
    const zRamp = Math.max(0, spec.kenBurnsZoom - 1);
    const nf = Math.max(1, Math.round(renderedLen * fps));
    const zExpr =
      `1+${zRamp.toFixed(4)}*(on/${nf})` +
      `+${spec.pulse.toFixed(3)}*pow(sin(PI*((on/${fps})+${off})*${bps.toFixed(4)}),2)`;
    return (
      `[0:v]split=2[b][a];` +
      `[b]${bg}[bg];[a]${fg}[fg];` +
      `[bg][fg]overlay=(W-w)/2:(H-h)/2[c];` +
      `[c]zoompan=z='${zExpr}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s=${W}x${H}:fps=${fps},` +
      `${gradeStr},setsar=1,fps=${fps}[vout]`
    );
  }
  // Clip: blurred-fit contain, keep motion crisp (no Ken Burns).
  return (
    `[0:v]split=2[b][a];` +
    `[b]${bg}[bg];[a]${fg}[fg];` +
    `[bg][fg]overlay=(W-w)/2:(H-h)/2,${gradeStr},setsar=1,fps=${fps}[vout]`
  );
}

/** ffmpeg argv to render one shot to an intermediate file. */
export function buildShotArgs(
  ws: WinShot,
  asset: Asset,
  spec: RenderSpec,
  map: AudioMap,
  renderedLen: number,
  outPath: string,
): string[] {
  // Pad the input a little longer than needed: -frames:v caps the output to an
  // exact frame count, but it can only cap a stream that already has >= N
  // frames, so the source must slightly overshoot.
  const padded = (renderedLen + 0.5).toFixed(3);
  const input: string[] =
    asset.kind === "still"
      ? ["-loop", "1", "-framerate", String(spec.fps), "-t", padded, "-i", asset.path]
      : (() => {
          const needsLoop =
            (asset.durationSec ?? 0) - ws.sourceIn < renderedLen + 0.5 - 1e-3;
          const pre = needsLoop ? ["-stream_loop", "-1"] : [];
          return [...pre, "-ss", ws.sourceIn.toFixed(3), "-t", padded, "-i", asset.path];
        })();
  return [
    "-y",
    "-hide_banner",
    "-loglevel",
    "error",
    ...input,
    "-filter_complex",
    shotFilter(asset, spec, map, renderedLen, ws.songStart),
    "-map",
    "[vout]",
    "-an",
    "-frames:v",
    // Exact frame count so the file duration == nominal renderedLen.
    String(frameCount(renderedLen, spec)),
    "-c:v",
    "libx264",
    "-preset",
    "veryfast",
    "-crf",
    "14",
    "-pix_fmt",
    "yuv420p",
    "-r",
    String(spec.fps),
    outPath,
  ];
}

/**
 * ffmpeg argv to stitch intermediates and mux the windowed song. Hard-cut runs
 * are concatenated into segments; segments are joined with xfade dissolves.
 */
export function buildStitchArgs(
  files: string[],
  renderedLen: number[],
  crossIn: boolean[],
  songPath: string,
  win: RenderWindow,
  spec: RenderSpec,
  outPath: string,
): string[] {
  const inputs: string[] = [];
  for (const f of files) inputs.push("-i", f);
  const audioIdx = files.length;
  const xf = snap(spec.crossfadeSec, spec.fps);

  // Segment shots into maximal hard-cut runs (a new segment starts wherever a
  // shot begins a section).
  const segments: number[][] = [];
  let cur: number[] = [0];
  for (let i = 1; i < files.length; i++) {
    if (crossIn[i]) {
      segments.push(cur);
      cur = [i];
    } else cur.push(i);
  }
  segments.push(cur);

  // Normalise every segment to a common timebase + fps so xfade accepts them
  // (concat inherits the source mp4 timebase, which differs from a raw stream).
  const norm = `settb=AVTB,fps=${spec.fps},format=yuv420p,setsar=1`;
  const chains: string[] = [];
  const segLabels: string[] = [];
  const segLens: number[] = [];
  segments.forEach((members, g) => {
    const len = members.reduce((s, i) => s + renderedLen[i], 0);
    segLens.push(len);
    const label = `seg${g}`;
    if (members.length === 1) {
      chains.push(`[${members[0]}:v]${norm}[${label}]`);
    } else {
      const ins = members.map((i) => `[${i}:v]`).join("");
      chains.push(`${ins}concat=n=${members.length}:v=1:a=0,${norm}[${label}]`);
    }
    segLabels.push(label);
  });

  if (segments.length === 1) {
    // Single segment: alias to [vout].
    chains.push(`[${segLabels[0]}]null[vout]`);
  } else {
    let prev = segLabels[0];
    let accLen = segLens[0];
    for (let g = 1; g < segments.length; g++) {
      const offset = Math.max(0, accLen - xf);
      const label = g === segments.length - 1 ? "vout" : `x${g}`;
      chains.push(
        `[${prev}][${segLabels[g]}]xfade=transition=fade:duration=${xf.toFixed(3)}:offset=${offset.toFixed(3)}[${label}]`,
      );
      prev = label;
      accLen = Number((accLen + segLens[g] - xf).toFixed(4));
    }
  }

  return [
    "-y",
    "-hide_banner",
    "-loglevel",
    "error",
    ...inputs,
    "-ss",
    win.startSec.toFixed(3),
    "-t",
    (win.endSec - win.startSec).toFixed(3),
    "-i",
    songPath,
    "-filter_complex",
    chains.join(";"),
    "-map",
    "[vout]",
    "-map",
    `${audioIdx}:a:0`,
    "-c:v",
    "libx264",
    "-preset",
    "medium",
    "-crf",
    "19",
    "-pix_fmt",
    "yuv420p",
    "-r",
    String(spec.fps),
    "-c:a",
    "aac",
    "-b:a",
    "192k",
    "-movflags",
    "+faststart",
    "-shortest",
    outPath,
  ];
}

export interface RenderProgress {
  stage: "shots" | "stitch";
  done: number;
  total: number;
}

export interface RenderResult {
  outPath: string;
  ok: boolean;
  shotsRendered: number;
  shotsReused: number;
  stderrTail: string;
}

/**
 * Full render. Renders (or reuses cached) intermediates into `workDir/shots`,
 * then stitches. Deterministic + resumable: an unchanged shot's intermediate is
 * reused across runs.
 */
export async function runRender(
  timeline: Timeline,
  assets: Asset[],
  map: AudioMap,
  spec: RenderSpec,
  songPath: string,
  workDir: string,
  outPath: string,
  win: RenderWindow,
  onProgress?: (p: RenderProgress) => void,
): Promise<RenderResult> {
  const ws = windowShots(timeline, spec, win);
  if (ws.length === 0) throw new Error("render window contains no shots");
  const D = crossfadeDurations(ws, spec);
  // Rendered length as an exact whole-frame value (matches -frames:v output),
  // so the xfade offset chain telescopes to the true window length.
  const renderedLen = ws.map((w, i) => frameCount(w.len + D[i], spec) / spec.fps);

  const shotsDir = join(workDir, "shots");
  mkdirSync(shotsDir, { recursive: true });

  const files: string[] = [];
  let rendered = 0;
  let reused = 0;
  for (let i = 0; i < ws.length; i++) {
    const asset = assets[ws[i].shot.assetIndex];
    const key = fnv(
      JSON.stringify([
        asset.path,
        asset.kind,
        ws[i].sourceIn,
        renderedLen[i],
        ws[i].songStart,
        spec,
        map.bpm,
        map.beats[0],
      ]),
    );
    const out = join(shotsDir, `shot_${String(i).padStart(4, "0")}_${key}.mp4`);
    if (existsSync(out)) {
      reused++;
    } else {
      const args = buildShotArgs(ws[i], asset, spec, map, renderedLen[i], out);
      const r = await run(ffmpegBin(), args);
      if (r.code !== 0) {
        return {
          outPath,
          ok: false,
          shotsRendered: rendered,
          shotsReused: reused,
          stderrTail: `shot ${i} (${asset.name}) failed:\n${r.stderr.slice(-1200)}`,
        };
      }
      rendered++;
    }
    files.push(out);
    onProgress?.({ stage: "shots", done: i + 1, total: ws.length });
  }

  onProgress?.({ stage: "stitch", done: 0, total: 1 });
  const crossIn = ws.map((w) => w.crossfadeIn);
  const stitchArgs = buildStitchArgs(files, renderedLen, crossIn, songPath, win, spec, outPath);
  const r = await run(ffmpegBin(), stitchArgs);
  onProgress?.({ stage: "stitch", done: 1, total: 1 });
  return {
    outPath,
    ok: r.code === 0,
    shotsRendered: rendered,
    shotsReused: reused,
    stderrTail: r.code === 0 ? "" : r.stderr.slice(-1500),
  };
}
