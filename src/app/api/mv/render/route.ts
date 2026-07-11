// POST /api/mv/render  { sessionId, mode: "smoke" | "full" }  -> starts a render
// GET  /api/mv/render?sessionId=..&mode=..                     -> poll progress
//
// Rendering can take a while (especially full), so the POST kicks off an async
// job and returns immediately; the client polls GET for progress. Progress is
// written to disk (survives dev-server restarts) and mirrored in a module-level
// map to prevent a second concurrent job for the same session+mode.

import { existsSync } from "node:fs";
import { runRender } from "@/lib/mv/render";
import {
  loadState,
  outputPath,
  sessionDir,
  writeProgress,
  readProgress,
  type ProgressState,
} from "@/lib/mv/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const running = new Map<string, boolean>();
const key = (id: string, mode: string) => `${id}:${mode}`;

const SMOKE_SECONDS = 15;

export async function POST(request: Request) {
  let body: { sessionId?: string; mode?: "smoke" | "full" };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "invalid JSON body" }, { status: 400 });
  }
  const { sessionId, mode } = body;
  if (!sessionId || (mode !== "smoke" && mode !== "full")) {
    return Response.json({ error: "sessionId and mode ('smoke'|'full') required" }, { status: 400 });
  }
  const state = loadState(sessionId);
  if (!state) return Response.json({ error: "unknown session" }, { status: 404 });

  const k = key(sessionId, mode);
  if (running.get(k)) {
    return Response.json({ started: false, alreadyRunning: true, progress: readProgress(sessionId, mode) });
  }

  running.set(k, true);
  const out = outputPath(sessionId, mode);
  const win =
    mode === "smoke"
      ? { startSec: 0, endSec: Math.min(SMOKE_SECONDS, state.songDurationSec) }
      : { startSec: 0, endSec: state.songDurationSec };

  writeProgress(sessionId, mode, { stage: "queued", done: 0, total: 1 });

  // Fire-and-forget; progress is polled via GET.
  void (async () => {
    try {
      const res = await runRender(
        state.timeline,
        state.assets,
        state.audiomap,
        state.spec,
        state.songPath,
        sessionDir(sessionId),
        out,
        win,
        (p) => {
          const prog: ProgressState = {
            stage: p.stage,
            done: p.done,
            total: p.total,
            message: p.stage === "shots" ? `Rendering shot ${p.done}/${p.total}` : "Stitching + muxing audio",
          };
          writeProgress(sessionId, mode, prog);
        },
      );
      writeProgress(sessionId, mode, {
        stage: res.ok ? "done" : "error",
        done: 1,
        total: 1,
        message: res.ok
          ? `Rendered ${res.shotsRendered} shots (${res.shotsReused} reused from cache)`
          : res.stderrTail,
        outputReady: res.ok,
      });
    } catch (e) {
      writeProgress(sessionId, mode, { stage: "error", done: 0, total: 1, message: (e as Error).message });
    } finally {
      running.delete(k);
    }
  })();

  return Response.json({ started: true });
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const sessionId = url.searchParams.get("sessionId");
  const mode = url.searchParams.get("mode");
  if (!sessionId || (mode !== "smoke" && mode !== "full")) {
    return Response.json({ error: "sessionId and mode required" }, { status: 400 });
  }
  const progress = readProgress(sessionId, mode) ?? { stage: "queued", done: 0, total: 1 };
  const outputReady = existsSync(outputPath(sessionId, mode));
  return Response.json({ progress, outputReady, running: running.get(key(sessionId, mode)) ?? false });
}
