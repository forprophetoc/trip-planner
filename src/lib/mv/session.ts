// Server-side session state for the "For Prophet MV" app.
//
// Each session gets a workdir under the OS temp dir (override with
// FOR_PROPHET_WORKDIR). Uploaded song + media, the derived analysis, and the
// rendered outputs all live there. State is persisted to state.json so a render
// request can reload everything even if the dev server restarted.

import { mkdirSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { randomUUID } from "node:crypto";
import type { Asset, AudioMap, Timeline, RenderSpec } from "./types";

export interface SessionState {
  id: string;
  createdAt: number;
  songName: string;
  songPath: string;
  songDurationSec: number;
  assets: Asset[];
  audiomap: AudioMap;
  timeline: Timeline;
  spec: RenderSpec;
  skipped: { name: string; reason: string }[];
  holds: { name: string; reason: string }[];
}

export function baseDir(): string {
  return process.env.FOR_PROPHET_WORKDIR || join(tmpdir(), "for-prophet-mv");
}

export function sessionDir(id: string): string {
  return join(baseDir(), id);
}

export function assetsDir(id: string): string {
  return join(sessionDir(id), "assets");
}

export function outputPath(id: string, mode: "smoke" | "full"): string {
  return join(sessionDir(id), `${mode}.mp4`);
}

export function progressPath(id: string, mode: "smoke" | "full"): string {
  return join(sessionDir(id), `${mode}.progress.json`);
}

export function newSession(): string {
  const id = randomUUID();
  mkdirSync(assetsDir(id), { recursive: true });
  return id;
}

export function saveState(state: SessionState): void {
  mkdirSync(sessionDir(state.id), { recursive: true });
  writeFileSync(join(sessionDir(state.id), "state.json"), JSON.stringify(state, null, 2));
}

export function loadState(id: string): SessionState | null {
  const p = join(sessionDir(id), "state.json");
  if (!existsSync(p)) return null;
  try {
    return JSON.parse(readFileSync(p, "utf8")) as SessionState;
  } catch {
    return null;
  }
}

export interface ProgressState {
  stage: "queued" | "shots" | "stitch" | "done" | "error";
  done: number;
  total: number;
  message?: string;
  outputReady?: boolean;
}

export function writeProgress(id: string, mode: "smoke" | "full", p: ProgressState): void {
  try {
    mkdirSync(sessionDir(id), { recursive: true });
    writeFileSync(progressPath(id, mode), JSON.stringify(p));
  } catch {
    // best-effort
  }
}

export function readProgress(id: string, mode: "smoke" | "full"): ProgressState | null {
  const p = progressPath(id, mode);
  if (!existsSync(p)) return null;
  try {
    return JSON.parse(readFileSync(p, "utf8")) as ProgressState;
  } catch {
    return null;
  }
}
