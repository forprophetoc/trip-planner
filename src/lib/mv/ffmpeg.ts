// ffmpeg / ffprobe process helpers. All shelling-out lives here so the rest of
// the pipeline stays pure and testable.
//
// Binaries are resolved from (in order): FOR_PROPHET_FFMPEG / FOR_PROPHET_FFPROBE
// env vars, then FFMPEG_PATH / FFPROBE_PATH, then plain `ffmpeg` / `ffprobe` on
// PATH. If ffprobe is unavailable we fall back to parsing `ffmpeg -i` output so
// the tool still runs on minimal installs.

import { spawn } from "node:child_process";

export interface ProbeResult {
  durationSec: number;
  width?: number;
  height?: number;
  hasAudio: boolean;
  hasVideo: boolean;
}

export interface RunResult {
  code: number;
  stdout: Buffer;
  stderr: string;
}

const FFMPEG =
  process.env.FOR_PROPHET_FFMPEG || process.env.FFMPEG_PATH || "ffmpeg";
const FFPROBE =
  process.env.FOR_PROPHET_FFPROBE || process.env.FFPROBE_PATH || "ffprobe";

export function ffmpegBin(): string {
  return FFMPEG;
}

/** Run a binary, capturing stdout as a Buffer and stderr as text. */
export function run(
  bin: string,
  args: string[],
  opts: { input?: Buffer; maxBuffer?: number } = {},
): Promise<RunResult> {
  return new Promise((resolve, reject) => {
    const child = spawn(bin, args, { stdio: ["pipe", "pipe", "pipe"] });
    const out: Buffer[] = [];
    let err = "";
    child.stdout.on("data", (d: Buffer) => out.push(d));
    child.stderr.on("data", (d: Buffer) => {
      err += d.toString();
      // Keep stderr bounded for long renders.
      if (err.length > 200_000) err = err.slice(-200_000);
    });
    child.on("error", reject);
    child.on("close", (code) =>
      resolve({ code: code ?? -1, stdout: Buffer.concat(out), stderr: err }),
    );
    if (opts.input) {
      child.stdin.write(opts.input);
      child.stdin.end();
    }
  });
}

/** Verify ffmpeg is present and executable. Throws with a clear message if not. */
export async function assertFfmpeg(): Promise<{ ffmpeg: string; ffprobe: boolean }> {
  try {
    const r = await run(FFMPEG, ["-hide_banner", "-version"]);
    if (r.code !== 0) throw new Error(r.stderr || "ffmpeg exited non-zero");
  } catch (e) {
    throw new Error(
      `ffmpeg not found or not runnable (tried "${FFMPEG}"). Install ffmpeg and ensure it is on PATH, or set FOR_PROPHET_FFMPEG. Underlying: ${(e as Error).message}`,
    );
  }
  let ffprobe = true;
  try {
    const r = await run(FFPROBE, ["-hide_banner", "-version"]);
    ffprobe = r.code === 0;
  } catch {
    ffprobe = false;
  }
  return { ffmpeg: FFMPEG, ffprobe };
}

const DURATION_RE = /Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/;
const VIDEO_RE = /Stream #\d+:\d+.*Video:.*?(\d{2,5})x(\d{2,5})/;
const AUDIO_RE = /Stream #\d+:\d+.*Audio:/;

/** Probe a media file for duration + streams, preferring ffprobe. */
export async function probe(path: string): Promise<ProbeResult> {
  // Try ffprobe (JSON) first.
  try {
    const r = await run(FFPROBE, [
      "-v",
      "error",
      "-show_entries",
      "format=duration:stream=codec_type,width,height",
      "-of",
      "json",
      path,
    ]);
    if (r.code === 0) {
      const j = JSON.parse(r.stdout.toString() || "{}");
      const streams: Array<{ codec_type?: string; width?: number; height?: number }> =
        j.streams || [];
      const v = streams.find((s) => s.codec_type === "video");
      return {
        durationSec: Number(j.format?.duration ?? 0),
        width: v?.width,
        height: v?.height,
        hasAudio: streams.some((s) => s.codec_type === "audio"),
        hasVideo: !!v,
      };
    }
  } catch {
    // fall through to ffmpeg parsing
  }
  // Fallback: parse `ffmpeg -i`.
  const r = await run(FFMPEG, ["-hide_banner", "-i", path]);
  const text = r.stderr;
  const d = DURATION_RE.exec(text);
  const durationSec = d
    ? Number(d[1]) * 3600 + Number(d[2]) * 60 + Number(d[3])
    : 0;
  const v = VIDEO_RE.exec(text);
  return {
    durationSec,
    width: v ? Number(v[1]) : undefined,
    height: v ? Number(v[2]) : undefined,
    hasAudio: AUDIO_RE.test(text),
    hasVideo: !!v,
  };
}

/**
 * Decode a song to mono float32 PCM at the given sample rate. Selects only the
 * audio stream (`-map 0:a:0`) so embedded album-art image streams are ignored.
 */
export async function decodePcm(
  songPath: string,
  sampleRate = 22050,
): Promise<Float32Array> {
  const r = await run(FFMPEG, [
    "-hide_banner",
    "-loglevel",
    "error",
    "-i",
    songPath,
    "-map",
    "0:a:0",
    "-ac",
    "1",
    "-ar",
    String(sampleRate),
    "-f",
    "f32le",
    "-",
  ]);
  if (r.code !== 0) {
    throw new Error(`ffmpeg failed to decode audio: ${r.stderr.slice(-500)}`);
  }
  const buf = r.stdout;
  return new Float32Array(
    buf.buffer,
    buf.byteOffset,
    Math.floor(buf.byteLength / 4),
  );
}
