// GET /api/mv/health — Stage 0 gate: is the ffmpeg toolchain present?
import { assertFfmpeg } from "@/lib/mv/ffmpeg";

// Spawns ffmpeg, so force the Node.js runtime (not edge) and never cache.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { ffmpeg, ffprobe } = await assertFfmpeg();
    return Response.json({ ok: true, ffmpeg, ffprobe });
  } catch (e) {
    return Response.json(
      { ok: false, error: (e as Error).message },
      { status: 503 },
    );
  }
}
