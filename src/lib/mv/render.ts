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

import { mkdirSync, existsSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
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

// Bump when the per-shot render filter changes, so cached intermediates from an
// older filter are not silently reused. v2: detail-preserving foreground upscale.
const RENDER_VERSION = "2";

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
  // Foreground detail-preserving upscale: many generated stills arrive small
  // (a few hundred px), so a plain fit-scale to 1080 looks soft. Pre-upscale 2×
  // and unsharp at that resolution, fit into the frame, then a light final
  // unsharp — this recovers a lot of perceived sharpness without new source.
  const fg =
    `scale=iw*2:ih*2:flags=lanczos,unsharp=5:5:1.0:5:5:0.0,` +
    `scale=${W}:${H}:force_original_aspect_ratio=decrease:flags=lanczos,` +
    `unsharp=3:3:0.5:3:3:0.0`;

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

/** Group shot indices into maximal hard-cut runs (a new segment begins wherever
 * a shot starts a section, i.e. crossfades in). */
export function planSegments(crossIn: boolean[]): number[][] {
  const segments: number[][] = [];
  let cur: number[] = [0];
  for (let i = 1; i < crossIn.length; i++) {
    if (crossIn[i]) {
      segments.push(cur);
      cur = [i];
    } else cur.push(i);
  }
  segments.push(cur);
  return segments;
}

const AUDIO_OUT = ["-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", "-shortest"];

/**
 * ffmpeg argv for the FINAL step: join the per-segment files and mux the song.
 * Segments were already concatenated (stream-copy) from the shot intermediates,
 * so this only decodes a handful of files — the xfade graph stays tiny. With a
 * single segment there are no dissolves, so the video is stream-copied and only
 * the audio is encoded (near-instant).
 */
export function buildFinalArgs(
  segFiles: string[],
  segLens: number[],
  songPath: string,
  win: RenderWindow,
  spec: RenderSpec,
  outPath: string,
): string[] {
  const audioIn = [
    "-ss",
    win.startSec.toFixed(3),
    "-t",
    (win.endSec - win.startSec).toFixed(3),
    "-i",
    songPath,
  ];

  const encode = [
    "-c:v", "libx264",
    // Speed/quality tunable via env (default: quality-leaning medium/19).
    "-preset", process.env.FOR_PROPHET_PRESET || "medium",
    "-crf", process.env.FOR_PROPHET_CRF || "19",
    "-pix_fmt", "yuv420p",
    "-r", String(spec.fps),
  ];

  if (segFiles.length === 1) {
    // No dissolves — one segment file is the whole cut. Re-encode it (the
    // intermediates are near-lossless crf14, so copying would balloon the file).
    return [
      "-y", "-hide_banner", "-loglevel", "error",
      "-i", segFiles[0],
      ...audioIn,
      "-map", "0:v:0", "-map", "1:a:0",
      ...encode,
      ...AUDIO_OUT,
      outPath,
    ];
  }

  const xf = snap(spec.crossfadeSec, spec.fps);
  const norm = `settb=AVTB,fps=${spec.fps},format=yuv420p,setsar=1`;
  const inputs = segFiles.flatMap((f) => ["-i", f]);
  const audioIdx = segFiles.length;
  const chains: string[] = segFiles.map((_, g) => `[${g}:v]${norm}[s${g}]`);
  let prev = "s0";
  let accLen = segLens[0];
  for (let g = 1; g < segFiles.length; g++) {
    const offset = Math.max(0, accLen - xf);
    const label = g === segFiles.length - 1 ? "vout" : `x${g}`;
    chains.push(
      `[${prev}][s${g}]xfade=transition=fade:duration=${xf.toFixed(3)}:offset=${offset.toFixed(3)}[${label}]`,
    );
    prev = label;
    accLen = Number((accLen + segLens[g] - xf).toFixed(4));
  }

  return [
    "-y", "-hide_banner", "-loglevel", "error",
    ...inputs,
    ...audioIn,
    "-filter_complex", chains.join(";"),
    "-map", "[vout]", "-map", `${audioIdx}:a:0`,
    ...encode,
    ...AUDIO_OUT,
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
        RENDER_VERSION,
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

  // Concatenate each hard-cut run into a segment file with the concat demuxer
  // (stream copy — no re-encode), so the final xfade step only decodes a handful
  // of segment files instead of every shot. This keeps the final graph tiny and
  // memory-light even for a long song.
  const crossIn = ws.map((w) => w.crossfadeIn);
  const segments = planSegments(crossIn);
  const segFiles: string[] = [];
  const segLens: number[] = [];
  for (let g = 0; g < segments.length; g++) {
    const members = segments[g];
    segLens.push(members.reduce((s, i) => s + renderedLen[i], 0));
    if (members.length === 1) {
      segFiles.push(files[members[0]]);
      continue;
    }
    const listPath = join(shotsDir, `seg_${g}.txt`);
    // Absolute paths: the concat demuxer resolves relative paths against the
    // list file's own directory, not the cwd.
    writeFileSync(listPath, members.map((i) => `file '${resolve(files[i])}'`).join("\n") + "\n");
    const segOut = join(shotsDir, `seg_${g}.mp4`);
    const cr = await run(ffmpegBin(), [
      "-y", "-hide_banner", "-loglevel", "error",
      "-f", "concat", "-safe", "0", "-i", listPath,
      "-c", "copy", segOut,
    ]);
    if (cr.code !== 0) {
      return {
        outPath, ok: false, shotsRendered: rendered, shotsReused: reused,
        stderrTail: `concat of segment ${g} failed:\n${cr.stderr.slice(-1200)}`,
      };
    }
    segFiles.push(segOut);
  }

  const finalArgs = buildFinalArgs(segFiles, segLens, songPath, win, spec, outPath);
  const r = await run(ffmpegBin(), finalArgs);
  onProgress?.({ stage: "stitch", done: 1, total: 1 });
  return {
    outPath,
    ok: r.code === 0,
    shotsRendered: rendered,
    shotsReused: reused,
    stderrTail: r.code === 0 ? "" : r.stderr.slice(-1500),
  };
}
