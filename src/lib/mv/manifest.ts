// Stage 1 — asset intake + classification.
//
// No timestamps, no perf/performance flag, no filename parsing for timing.
// Each asset is classified only as still (image) or clip (video) and tagged
// with its bucket = its parent folder name (drive, festival, club, crowd,
// bonfire, beach, portrait, spiritual, …). All timing is derived from the
// audio downstream — nothing here carries a user-entered time.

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

/** Classify a single file by extension alone. Returns null for unsupported types. */
export function classify(name: string): AssetKind | null {
  return kindForExt(extOf(name));
}

/** Normalise a bucket label (parent folder) to a clean lowercase tag. */
export function normalizeBucket(raw: string | undefined): string {
  const b = (raw ?? "").trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return b || "misc";
}

export interface IntakeFile {
  path: string;
  name: string;
  /** Parent folder name, used as the scene bucket. */
  bucket?: string;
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
  /** Distinct buckets found, in first-seen order. */
  buckets: string[];
}

/**
 * Turn probed files into typed assets. Unreadable / zero-byte files become
 * `holds` — the caller must surface them, never silently drop (an Iron Rule).
 */
export function intake(files: IntakeFile[]): IntakeResult {
  const assets: Asset[] = [];
  const skipped: IntakeIssue[] = [];
  const holds: IntakeIssue[] = [];
  const buckets: string[] = [];

  for (const f of files) {
    const kind = classify(f.name);
    if (!kind) {
      skipped.push({ name: f.name, reason: `unsupported extension (.${extOf(f.name)})` });
      continue;
    }
    if (f.bytes === 0) {
      holds.push({ name: f.name, reason: "zero-byte file" });
      continue;
    }
    if (kind === "clip" && (!f.probe || !f.probe.durationSec)) {
      holds.push({ name: f.name, reason: "clip has no readable duration (corrupt / unreadable)" });
      continue;
    }
    const bucket = normalizeBucket(f.bucket);
    if (!buckets.includes(bucket)) buckets.push(bucket);
    assets.push({
      path: f.path,
      name: f.name,
      kind,
      bucket,
      durationSec: f.probe?.durationSec,
      width: f.probe?.width,
      height: f.probe?.height,
      bytes: f.bytes,
    });
  }
  return { assets, skipped, holds, buckets };
}
