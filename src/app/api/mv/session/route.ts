// POST /api/mv/session — upload the song + bucketed media, analyse, and plan.
//
// Multipart form fields:
//   song   : one audio file (required)
//   media  : one or more image/video files (repeatable)
//   bucket : the scene bucket (parent folder) for each media file, in the same
//            order as the media fields (repeatable). Optional; defaults to "misc".
//
// Returns { sessionId, songDurationSec, audiomap, assets, timeline, buckets,
//           holds, skipped, notes } so the UI can show the beat/section map
//           before any rendering happens. NO timestamps are read from filenames;
//           all timing is derived from the audio.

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
  const bucketLabels = form.getAll("bucket").map((b) => String(b));

  const id = newSession();

  const songPath = join(sessionDir(id), "song" + extOrMp3(song.name));
  await writeFile(songPath, Buffer.from(await song.arrayBuffer()));

  const files: IntakeFile[] = [];
  for (let i = 0; i < media.length; i++) {
    const m = media[i];
    const name = safeName(m.name);
    const path = join(assetsDir(id), `${i}_${name}`);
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
      bucket: bucketLabels[i],
      bytes: buf.byteLength,
      probe: pr ? { durationSec: pr.durationSec || undefined, width: pr.width, height: pr.height } : undefined,
    });
  }

  const songInfo = await probe(songPath);
  const pcm = await decodePcm(songPath, 22050);
  const audiomap = analyze(pcm, 22050);
  const songDurationSec = songInfo.durationSec || audiomap.durationSec;

  const { assets, skipped, holds, buckets } = intake(files);
  if (assets.length === 0) {
    return Response.json({ error: "no usable assets", skipped, holds }, { status: 422 });
  }
  const timeline = buildTimeline(assets, audiomap, DEFAULT_RENDER_SPEC);
  const issues = validateTimeline(timeline, assets, audiomap);
  if (issues.length) {
    return Response.json({ error: "timeline failed validation", issues, holds }, { status: 500 });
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
    assets: assets.map((a, i) => ({ index: i, name: a.name, kind: a.kind, bucket: a.bucket, durationSec: a.durationSec })),
    buckets,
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
