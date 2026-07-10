// Stage 1 — asset intake + classification.
//
// Filename rule (architect-confirmed): files prefixed `perf_<seconds>` are
// performance clips locked to that second of the song (e.g. perf_75.mp4 ->
// 1:15). A `perf_<mm>-<ss>` form is also accepted. Everything else is free
// b-roll. Image extensions -> still; video extensions -> clip.

import type { Asset, AssetKind } from "./types";

const IMAGE_EXT = new Set([
  "jpg",
  "jpeg",
  "png",
  "webp",
  "gif",
  "bmp",
  "tif",
  "tiff",
  "heic",
  "avif",
]);
const VIDEO_EXT = new Set(["mp4", "mov", "m4v", "webm", "mkv", "avi"]);

export function extOf(name: string): string {
  const i = name.lastIndexOf(".");
  return i >= 0 ? name.slice(i + 1).toLowerCase() : "";
}

export function kindForExt(ext: string): AssetKind | null {
  if (IMAGE_EXT.has(ext)) return "still";
  if (VIDEO_EXT.has(ext)) return "clip";
  return null;
}

/**
 * Parse a `perf_` lock time from a filename. Returns undefined if the file is
 * b-roll. Accepts `perf_75`, `perf_75.5`, and `perf_1-15` (mm-ss).
 */
export function parseLockSec(name: string): number | undefined {
  const base = name.replace(/\.[^.]+$/, "");
  const m = /^perf[_-](.+)$/i.exec(base);
  if (!m) return undefined;
  const token = m[1];
  const mmss = /^(\d+)-(\d{1,2})$/.exec(token);
  if (mmss) return Number(mmss[1]) * 60 + Number(mmss[2]);
  const sec = /^(\d+(?:\.\d+)?)/.exec(token);
  if (sec) return Number(sec[1]);
  return undefined;
}

export interface Classified {
  kind: AssetKind;
  role: "performance" | "broll";
  lockSec?: number;
}

/** Classify a single file by name alone. Returns null for unsupported types. */
export function classify(name: string): Classified | null {
  const kind = kindForExt(extOf(name));
  if (!kind) return null;
  const lockSec = parseLockSec(name);
  return {
    kind,
    role: lockSec === undefined ? "broll" : "performance",
    lockSec,
  };
}

export interface IntakeFile {
  path: string;
  name: string;
  bytes: number;
  probe?: { durationSec?: number; width?: number; height?: number };
}

export interface IntakeIssue {
  name: string;
  reason: string;
}

export interface IntakeResult {
  assets: Asset[];
  skipped: IntakeIssue[];
  holds: IntakeIssue[];
}

/**
 * Turn probed files into typed assets, validating lock times against the song
 * duration. Unreadable / zero-byte / out-of-range files become `holds` — the
 * caller must surface them, never silently drop (an Iron Rule).
 */
export function intake(files: IntakeFile[], songDurationSec: number): IntakeResult {
  const assets: Asset[] = [];
  const skipped: IntakeIssue[] = [];
  const holds: IntakeIssue[] = [];

  for (const f of files) {
    const c = classify(f.name);
    if (!c) {
      skipped.push({ name: f.name, reason: `unsupported extension (.${extOf(f.name)})` });
      continue;
    }
    if (f.bytes === 0) {
      holds.push({ name: f.name, reason: "zero-byte file" });
      continue;
    }
    if (c.kind === "clip" && (!f.probe || !f.probe.durationSec)) {
      holds.push({ name: f.name, reason: "clip has no readable duration (corrupt / unreadable)" });
      continue;
    }
    if (c.role === "performance" && c.lockSec !== undefined) {
      if (c.lockSec < 0 || c.lockSec > songDurationSec) {
        holds.push({
          name: f.name,
          reason: `lock time ${c.lockSec}s is outside the song [0, ${songDurationSec.toFixed(1)}s]`,
        });
        continue;
      }
    }
    assets.push({
      path: f.path,
      name: f.name,
      kind: c.kind,
      role: c.role,
      lockSec: c.lockSec,
      durationSec: f.probe?.durationSec,
      width: f.probe?.width,
      height: f.probe?.height,
      bytes: f.bytes,
    });
  }
  return { assets, skipped, holds };
}
