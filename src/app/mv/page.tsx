"use client";

// "For Prophet MV" — beat-synced music-video assembler UI.
// Flow: upload song + media -> analyse -> review the beat/section map ->
// render a 15s smoke -> render the full song. Nothing renders until you see
// (and approve) the detected map.

import { useCallback, useEffect, useRef, useState } from "react";

interface Section {
  index: number;
  startSec: number;
  endSec: number;
  startBeat: number;
  endBeat: number;
  energy: number;
}
interface AudioMap {
  bpm: number;
  durationSec: number;
  beats: number[];
  beatEnergy: number[];
  sections: Section[];
  hash: string;
}
interface AssetLite {
  index: number;
  name: string;
  kind: "still" | "clip";
  role: "performance" | "broll";
  lockSec?: number;
  durationSec?: number;
}
interface Shot {
  index: number;
  startSec: number;
  endSec: number;
  assetIndex: number;
  treatment: string;
  crossfadeIn: boolean;
  section: number;
  locked: boolean;
}
interface Timeline {
  durationSec: number;
  fps: number;
  width: number;
  height: number;
  shots: Shot[];
  notes: string[];
}
interface SessionResp {
  sessionId: string;
  songName: string;
  songDurationSec: number;
  audiomap: AudioMap;
  assets: AssetLite[];
  timeline: Timeline;
  skipped: { name: string; reason: string }[];
  holds: { name: string; reason: string }[];
  notes: string[];
}
interface Progress {
  stage: "queued" | "shots" | "stitch" | "done" | "error";
  done: number;
  total: number;
  message?: string;
  outputReady?: boolean;
}

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

export default function MVPage() {
  const [song, setSong] = useState<File | null>(null);
  const [media, setMedia] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<SessionResp | null>(null);
  const [health, setHealth] = useState<{ ok: boolean; error?: string } | null>(null);

  useEffect(() => {
    fetch("/api/mv/health")
      .then((r) => r.json())
      .then(setHealth)
      .catch(() => setHealth({ ok: false, error: "health check failed" }));
  }, []);

  const analyze = useCallback(async () => {
    if (!song || media.length === 0) return;
    setBusy(true);
    setError(null);
    setData(null);
    try {
      const fd = new FormData();
      fd.append("song", song);
      media.forEach((m) => fd.append("media", m));
      const r = await fetch("/api/mv/session", { method: "POST", body: fd });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "analysis failed");
      setData(j);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }, [song, media]);

  const perfCount = media.filter((m) => /^perf[_-]/i.test(m.name)).length;

  return (
    <div className="min-h-screen bg-neutral-950 text-neutral-100 font-sans">
      <div className="mx-auto max-w-5xl px-5 py-8">
        <header className="mb-8">
          <h1 className="text-3xl font-bold tracking-tight">
            <span className="text-red-500">For</span>{" "}
            <span className="text-amber-400">Prophet</span>{" "}
            <span className="text-green-500">MV</span>
          </h1>
          <p className="mt-1 text-sm text-neutral-400">
            Beat-synced music-video assembler. Upload the song + your finished shots; it cuts a
            16:9 video to the beat and muxes the original track. Nothing is uploaded to any cloud —
            ffmpeg does the work on this machine.
          </p>
        </header>

        {health && !health.ok && (
          <Banner tone="error">
            ffmpeg not available — {health.error}. Install ffmpeg + ffprobe and reload.
          </Banner>
        )}

        {/* Upload */}
        <section className="rounded-xl border border-neutral-800 bg-neutral-900/60 p-5">
          <h2 className="mb-4 text-sm font-semibold uppercase tracking-wide text-neutral-400">
            1 · Assets
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <FilePicker
              label="Song (mp3 / wav / m4a)"
              accept="audio/*"
              onPick={(f) => setSong(f[0] ?? null)}
              summary={song ? song.name : "No song selected"}
            />
            <FilePicker
              label="Media (images + clips)"
              accept="image/*,video/*"
              multiple
              onPick={(f) => setMedia(f)}
              summary={
                media.length
                  ? `${media.length} files · ${perfCount} performance-locked`
                  : "No media selected"
              }
            />
          </div>
          <p className="mt-3 text-xs text-neutral-500">
            Name a singing clip <code className="text-amber-400">perf_&lt;seconds&gt;.mp4</code>{" "}
            (e.g. <code className="text-amber-400">perf_75.mp4</code> locks it to 1:15). Everything
            else is free b-roll.
          </p>
          <div className="mt-4 flex items-center gap-3">
            <button
              onClick={analyze}
              disabled={!song || media.length === 0 || busy || (health ? !health.ok : false)}
              className="rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-neutral-950 transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {busy ? "Analysing…" : "Analyse beat + plan timeline"}
            </button>
            {busy && <span className="text-xs text-neutral-400">decoding, detecting tempo, cutting the grid…</span>}
          </div>
          {error && <Banner tone="error">{error}</Banner>}
        </section>

        {data && <Results data={data} />}
      </div>
    </div>
  );
}

function Results({ data }: { data: SessionResp }) {
  return (
    <>
      <section className="mt-6 rounded-xl border border-neutral-800 bg-neutral-900/60 p-5">
        <h2 className="mb-4 text-sm font-semibold uppercase tracking-wide text-neutral-400">
          2 · Detected beat + section map
        </h2>
        <div className="mb-4 flex flex-wrap gap-4 text-sm">
          <Stat label="Tempo" value={`${data.audiomap.bpm.toFixed(1)} BPM`} />
          <Stat label="Length" value={fmt(data.songDurationSec)} />
          <Stat label="Beats" value={String(data.audiomap.beats.length)} />
          <Stat label="Sections" value={String(data.audiomap.sections.length)} />
          <Stat label="Shots" value={String(data.timeline.shots.length)} />
        </div>
        <BeatMap map={data.audiomap} />
        <TimelineStrip data={data} />
        {(data.holds.length > 0 || data.skipped.length > 0 || data.notes.length > 0) && (
          <div className="mt-4 space-y-2">
            {data.holds.map((h) => (
              <Banner key={h.name} tone="error">
                HELD “{h.name}”: {h.reason}
              </Banner>
            ))}
            {data.skipped.map((s) => (
              <Banner key={s.name} tone="warn">
                Skipped “{s.name}”: {s.reason}
              </Banner>
            ))}
            {data.notes.map((n, i) => (
              <Banner key={i} tone={n.startsWith("ESCALATE") ? "warn" : "info"}>
                {n}
              </Banner>
            ))}
          </div>
        )}
        <AssetList assets={data.assets} />
      </section>

      <RenderPanel data={data} />
    </>
  );
}

const SECTION_COLORS = [
  "#ef4444",
  "#f59e0b",
  "#22c55e",
  "#3b82f6",
  "#a855f7",
  "#ec4899",
  "#14b8a6",
  "#eab308",
];

function BeatMap({ map }: { map: AudioMap }) {
  const W = 1000;
  const H = 90;
  const dur = map.durationSec;
  const x = (t: number) => (t / dur) * W;
  return (
    <div className="overflow-x-auto rounded-lg border border-neutral-800 bg-neutral-950 p-2">
      <svg viewBox={`0 0 ${W} ${H + 24}`} className="w-full" style={{ minWidth: 640 }}>
        {/* sections */}
        {map.sections.map((s) => (
          <g key={s.index}>
            <rect
              x={x(s.startSec)}
              y={0}
              width={x(s.endSec) - x(s.startSec)}
              height={H}
              fill={SECTION_COLORS[s.index % SECTION_COLORS.length]}
              opacity={0.12 + s.energy * 0.25}
            />
            <line
              x1={x(s.startSec)}
              y1={0}
              x2={x(s.startSec)}
              y2={H}
              stroke={SECTION_COLORS[s.index % SECTION_COLORS.length]}
              strokeWidth={1.5}
            />
            <text x={x(s.startSec) + 3} y={12} fontSize={9} fill="#d4d4d4">
              §{s.index} · {fmt(s.startSec)}
            </text>
          </g>
        ))}
        {/* per-beat energy bars */}
        {map.beats.map((t, i) => {
          const e = map.beatEnergy[i] ?? 0;
          const bh = 6 + e * (H - 24);
          return (
            <line
              key={i}
              x1={x(t)}
              y1={H}
              x2={x(t)}
              y2={H - bh}
              stroke="#fbbf24"
              strokeWidth={0.6}
              opacity={0.5}
            />
          );
        })}
        {/* downbeat ticks */}
        {map.beats.map((t, i) =>
          i % 4 === 0 ? (
            <line key={`d${i}`} x1={x(t)} y1={H} x2={x(t)} y2={H + 5} stroke="#737373" strokeWidth={0.8} />
          ) : null,
        )}
        <line x1={0} y1={H} x2={W} y2={H} stroke="#404040" strokeWidth={1} />
      </svg>
      <p className="px-1 pt-1 text-[11px] text-neutral-500">
        Coloured blocks = sections (brighter = higher energy). Gold bars = per-beat energy. Ticks
        below = downbeats. Cuts land on these.
      </p>
    </div>
  );
}

function TimelineStrip({ data }: { data: SessionResp }) {
  const W = 1000;
  const dur = data.timeline.durationSec;
  const x = (t: number) => (t / dur) * W;
  const colorFor = (assetIndex: number) => {
    const a = data.assets[assetIndex];
    if (!a) return "#525252";
    if (a.role === "performance") return "#22c55e";
    return a.kind === "still" ? "#60a5fa" : "#f472b6";
  };
  return (
    <div className="mt-3 overflow-x-auto rounded-lg border border-neutral-800 bg-neutral-950 p-2">
      <svg viewBox={`0 0 ${W} 40`} className="w-full" style={{ minWidth: 640 }}>
        {data.timeline.shots.map((s) => (
          <g key={s.index}>
            <rect
              x={x(s.startSec)}
              y={8}
              width={Math.max(0.5, x(s.endSec) - x(s.startSec) - 0.5)}
              height={24}
              fill={colorFor(s.assetIndex)}
              opacity={s.locked ? 1 : 0.55}
              rx={1.5}
            />
            {s.locked && (
              <rect
                x={x(s.startSec)}
                y={4}
                width={2}
                height={32}
                fill="#fff"
              />
            )}
          </g>
        ))}
      </svg>
      <p className="px-1 pt-1 text-[11px] text-neutral-500">
        Timeline · <span className="text-green-400">green = performance (locked)</span> ·{" "}
        <span className="text-blue-400">blue = still</span> ·{" "}
        <span className="text-pink-400">pink = b-roll clip</span>. White ticks mark locked entrances.
      </p>
    </div>
  );
}

function AssetList({ assets }: { assets: AssetLite[] }) {
  return (
    <div className="mt-4">
      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-neutral-500">
        Assets ({assets.length})
      </h3>
      <div className="flex flex-wrap gap-2">
        {assets.map((a) => (
          <span
            key={a.index}
            className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs ${
              a.role === "performance"
                ? "border-green-700 bg-green-950/50 text-green-300"
                : "border-neutral-700 bg-neutral-800/50 text-neutral-300"
            }`}
          >
            <span className="font-mono">{a.name}</span>
            <span className="text-neutral-500">
              {a.kind}
              {a.role === "performance" && a.lockSec !== undefined ? ` @ ${fmt(a.lockSec)}` : ""}
            </span>
          </span>
        ))}
      </div>
    </div>
  );
}

function RenderPanel({ data }: { data: SessionResp }) {
  const [smokeDone, setSmokeDone] = useState(false);
  return (
    <section className="mt-6 rounded-xl border border-neutral-800 bg-neutral-900/60 p-5">
      <h2 className="mb-4 text-sm font-semibold uppercase tracking-wide text-neutral-400">
        3 · Render
      </h2>
      <div className="grid gap-6 md:grid-cols-2">
        <RenderJob
          sessionId={data.sessionId}
          mode="smoke"
          label="Smoke test (first 15s)"
          hint="Fast preview at full quality. Watch it before committing to the full render."
          onDone={() => setSmokeDone(true)}
        />
        <RenderJob
          sessionId={data.sessionId}
          mode="full"
          label={`Full render (${fmt(data.songDurationSec)})`}
          hint={
            smokeDone
              ? "Renders the whole song. Shots are cached, so this reuses the smoke's work."
              : "Run the smoke test first and confirm it looks right."
          }
          disabled={!smokeDone}
        />
      </div>
    </section>
  );
}

function RenderJob({
  sessionId,
  mode,
  label,
  hint,
  disabled,
  onDone,
}: {
  sessionId: string;
  mode: "smoke" | "full";
  label: string;
  hint: string;
  disabled?: boolean;
  onDone?: () => void;
}) {
  const [progress, setProgress] = useState<Progress | null>(null);
  const [ready, setReady] = useState(false);
  const [running, setRunning] = useState(false);
  const poll = useRef<ReturnType<typeof setInterval> | null>(null);
  const [videoKey, setVideoKey] = useState(0);

  const stopPoll = () => {
    if (poll.current) clearInterval(poll.current);
    poll.current = null;
  };
  useEffect(() => () => stopPoll(), []);

  const start = async () => {
    setRunning(true);
    setReady(false);
    setProgress({ stage: "queued", done: 0, total: 1 });
    await fetch("/api/mv/render", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sessionId, mode }),
    });
    stopPoll();
    poll.current = setInterval(async () => {
      const r = await fetch(`/api/mv/render?sessionId=${sessionId}&mode=${mode}`);
      const j = await r.json();
      setProgress(j.progress);
      if (j.progress?.stage === "done") {
        stopPoll();
        setRunning(false);
        setReady(true);
        setVideoKey((k) => k + 1);
        onDone?.();
      } else if (j.progress?.stage === "error") {
        stopPoll();
        setRunning(false);
      }
    }, 700);
  };

  const pct =
    progress && progress.stage === "shots" && progress.total
      ? Math.round((progress.done / progress.total) * 100)
      : progress?.stage === "stitch"
        ? 95
        : progress?.stage === "done"
          ? 100
          : 0;

  return (
    <div className={`rounded-lg border border-neutral-800 bg-neutral-950 p-4 ${disabled ? "opacity-50" : ""}`}>
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-sm font-semibold">{label}</h3>
        <button
          onClick={start}
          disabled={disabled || running}
          className="rounded-md bg-neutral-100 px-3 py-1.5 text-xs font-semibold text-neutral-950 transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-40"
        >
          {running ? "Rendering…" : ready ? "Re-render" : "Render"}
        </button>
      </div>
      <p className="mb-3 text-xs text-neutral-500">{hint}</p>

      {progress && progress.stage !== "done" && progress.stage !== "error" && (
        <div>
          <div className="h-2 overflow-hidden rounded-full bg-neutral-800">
            <div className="h-full bg-amber-500 transition-all" style={{ width: `${pct}%` }} />
          </div>
          <p className="mt-1.5 text-xs text-neutral-400">{progress.message ?? "Starting…"}</p>
        </div>
      )}
      {progress?.stage === "error" && (
        <Banner tone="error">
          Render failed: <span className="font-mono text-[11px]">{progress.message}</span>
        </Banner>
      )}

      {ready && (
        <div className="mt-3">
          <video
            key={videoKey}
            controls
            className="w-full rounded-md border border-neutral-800 bg-black"
            src={`/api/mv/output/${sessionId}?mode=${mode}&t=${videoKey}`}
          />
          <a
            href={`/api/mv/output/${sessionId}?mode=${mode}`}
            download={`for-prophet-${mode}.mp4`}
            className="mt-2 inline-block text-xs font-semibold text-amber-400 hover:text-amber-300"
          >
            ↓ Download {mode}.mp4
          </a>
          {progress?.message && <p className="mt-1 text-[11px] text-neutral-500">{progress.message}</p>}
        </div>
      )}
    </div>
  );
}

function FilePicker({
  label,
  accept,
  multiple,
  onPick,
  summary,
}: {
  label: string;
  accept: string;
  multiple?: boolean;
  onPick: (files: File[]) => void;
  summary: string;
}) {
  return (
    <label className="block cursor-pointer rounded-lg border border-dashed border-neutral-700 bg-neutral-950 p-4 transition hover:border-amber-500/60">
      <span className="block text-xs font-semibold text-neutral-300">{label}</span>
      <span className="mt-1 block text-xs text-neutral-500">{summary}</span>
      <input
        type="file"
        accept={accept}
        multiple={multiple}
        className="hidden"
        onChange={(e) => onPick(Array.from(e.target.files ?? []))}
      />
    </label>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-neutral-800/50 px-3 py-2">
      <div className="text-[10px] uppercase tracking-wide text-neutral-500">{label}</div>
      <div className="text-lg font-semibold tabular-nums">{value}</div>
    </div>
  );
}

function Banner({ tone, children }: { tone: "error" | "warn" | "info"; children: React.ReactNode }) {
  const tones = {
    error: "border-red-800 bg-red-950/50 text-red-300",
    warn: "border-amber-800 bg-amber-950/40 text-amber-300",
    info: "border-neutral-700 bg-neutral-800/40 text-neutral-300",
  };
  return (
    <div className={`mt-2 rounded-lg border px-3 py-2 text-xs ${tones[tone]}`}>{children}</div>
  );
}
