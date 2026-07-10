// POST /api/mv/session — upload the song + media, analyse, and plan.
//
// Multipart form fields:
//   song   : one audio file (required)
//   media  : one or more image/video files (repeatable)
// Returns { sessionId, songDurationSec, audiomap, assets, timeline, holds,
//           skipped, notes } so the UI can show the beat/section map before
//           any rendering happens.

import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { assertFfmpeg, decodePcm, probe } from "@/lib/mv/ffmpeg";
import { analyze } from "@/lib/mv/analyze";
import { intake, type IntakeFile } from "@/lib/mv/manifest";
import { buildTimeline, validateTimeline } from "@/lib/mv/timeline";
import { DEFAULT_RENDER_SPEC } from "@/lib/mv/types";
import { newSession, assetsDir, sessionDir, saveState } from "@/lib/mv/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Sanitise an uploaded filename to a safe basename (keep the perf_ prefix).
function safeName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, "_").replace(/_+/g, "_").slice(-120);
}

export async function POST(request: Request) {
  try {
    await assertFfmpeg();
  } catch (e) {
    return Response.json(
      { error: `ffmpeg unavailable: ${(e as Error).message}` },
      { status: 503 },
    );
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return Response.json({ error: "expected multipart/form-data" }, { status: 400 });
  }

  const song = form.get("song");
  if (!(song instanceof File) || song.size === 0) {
    return Response.json({ error: "missing 'song' file" }, { status: 400 });
  }
  const media = form.getAll("media").filter((m): m is File => m instanceof File);
  if (media.length === 0) {
    return Response.json({ error: "add at least one image or clip" }, { status: 400 });
  }

  const id = newSession();

  // Persist song.
  const songPath = join(sessionDir(id), "song" + extOrMp3(song.name));
  await writeFile(songPath, Buffer.from(await song.arrayBuffer()));

  // Persist + probe media.
  const files: IntakeFile[] = [];
  for (const m of media) {
    const name = safeName(m.name);
    const path = join(assetsDir(id), name);
    const buf = Buffer.from(await m.arrayBuffer());
    await writeFile(path, buf);
    let pr;
    try {
      pr = await probe(path);
    } catch {
      pr = undefined;
    }
    files.push({
      path,
      name,
      bytes: buf.byteLength,
      probe: pr ? { durationSec: pr.durationSec || undefined, width: pr.width, height: pr.height } : undefined,
    });
  }

  // Analyse the song.
  const songInfo = await probe(songPath);
  const pcm = await decodePcm(songPath, 22050);
  const audiomap = analyze(pcm, 22050);
  const songDurationSec = songInfo.durationSec || audiomap.durationSec;

  // Intake + timeline.
  const { assets, skipped, holds } = intake(files, songDurationSec);
  if (assets.length === 0) {
    return Response.json(
      { error: "no usable assets", skipped, holds },
      { status: 422 },
    );
  }
  const timeline = buildTimeline(assets, audiomap, DEFAULT_RENDER_SPEC);
  const issues = validateTimeline(timeline, assets);
  if (issues.length) {
    return Response.json(
      { error: "timeline failed validation", issues, holds },
      { status: 500 },
    );
  }

  saveState({
    id,
    createdAt: Date.now(),
    songName: song.name,
    songPath,
    songDurationSec,
    assets,
    audiomap,
    timeline,
    spec: DEFAULT_RENDER_SPEC,
    skipped,
    holds,
  });

  return Response.json({
    sessionId: id,
    songName: song.name,
    songDurationSec,
    audiomap: {
      bpm: audiomap.bpm,
      durationSec: audiomap.durationSec,
      beats: audiomap.beats,
      beatEnergy: audiomap.beatEnergy,
      sections: audiomap.sections,
      hash: audiomap.hash,
    },
    assets: assets.map((a, i) => ({ index: i, ...a })),
    timeline,
    skipped,
    holds,
    notes: timeline.notes,
  });
}

function extOrMp3(name: string): string {
  const i = name.lastIndexOf(".");
  return i >= 0 ? name.slice(i).toLowerCase() : ".mp3";
}
