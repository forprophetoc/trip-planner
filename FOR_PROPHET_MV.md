# For Prophet MV — beat-synced music-video assembler

A local, one-command-ish tool that takes a folder of finished assets (still images
and/or motion clips) plus a song, and outputs a 16:9 music video cut to the beat with
the original song muxed in. It runs entirely on your machine — **ffmpeg does all the
work, no paid APIs, nothing is uploaded to any cloud.**

It does **not** generate imagery. Make your shots first (HeyGen / Veo / Hedra / Flow /
camera), then feed the finished files in here.

## Requirements

- **Node.js ≥ 20.9**
- **ffmpeg + ffprobe on your `PATH`** (`brew install ffmpeg`, `apt install ffmpeg`, or a
  static build). ffprobe is optional — the tool falls back to parsing `ffmpeg -i` — but
  installing it is recommended.
- If ffmpeg isn't on `PATH`, point the tool at it:
  `FOR_PROPHET_FFMPEG=/path/to/ffmpeg FOR_PROPHET_FFPROBE=/path/to/ffprobe`.

## Run it

```bash
npm install
npm run dev
# open http://localhost:3000/mv
```

Then in the browser:

1. **Assets** — pick your song, then pick a **folder of your shots** (see buckets below).
2. **Analyse** — the tool decodes the song, detects tempo / beats / sections, and plans a
   timeline. You see the beat/section map and the shot layout **before** anything renders.
3. **Smoke test** — render the first 15 seconds at full quality and watch it.
4. **Full render** — render the whole song. Shots are cached, so this reuses the smoke's work.

Rendered files download as `smoke.mp4` / `full.mp4` (1920×1080, 30 fps, H.264 + AAC).

## No timestamps — buckets + the edit arc

**You never enter a time for anything.** Every cut is derived from the audio (beats + detected
sections). You only tell the tool *what kind of shot each file is* by putting it in a scene
folder — the folder name is its **bucket**:

```
my-shots/
  spiritual/   portrait/   beach/   bonfire/
  drive/       crowd/      festival/   club/
```

Each bucket has an intrinsic energy, and the **edit arc** matches buckets to the song's sections
automatically: calm/low-energy sections pull `spiritual` / `portrait` / `beach`; high-energy
sections pull `crowd` / `festival` / `club`. Stills get Ken Burns + blurred-fit; clips are
trimmed to their span; section changes crossfade. Unknown folder names are treated as
mid-energy, and a flat folder (no subfolders) just becomes one bucket.

## What each shot gets

- **Stills** → contained into 16:9 over a **blurred cover of themselves** (faces are never
  cropped), a slow **Ken Burns** move, and a subtle **beat pulse**.
- **Clips** → trimmed to their span, same blurred-fit framing.
- **Section changes** → crossfade dissolve; everything else is a hard cut on the beat.
- **Grade** → vignette, subtle film grain, cinematic letterbox — applied consistently.

## Architecture (each stage is independently checkable)

```
src/lib/mv/
  analyze.ts    Stage 2 — PCM → tempo, beats, sections, energy (pure DSP, deterministic)
  manifest.ts   Stage 1 — classify files (still vs clip), tag bucket = parent folder, validate
  timeline.ts   Stage 3 — edit arc: place all assets on the beat grid by section energy;
                asserts coverage 0→dur + every cut traces to a beat (no user times)
  render.ts     Stage 4/Final — two-stage ffmpeg render (per-shot intermediates → stitch)
  ffmpeg.ts     locate/run ffmpeg+ffprobe, probe media, decode PCM
  session.ts    server-side session workdirs + progress
  types.ts      shared types + DEFAULT_RENDER_SPEC

src/app/mv/            the UI (upload → map → smoke → full)
src/app/api/mv/        health · session · render · output route handlers
scripts/mv/            verification harnesses (analysis / timeline / smoke render)
```

### Why the analysis runs in Node (not a browser beat-detection lib)

Beat/section analysis is pure DSP on ffmpeg-decoded PCM (spectral-flux onset → autocorrelation
tempo with parabolic interpolation → comb-filter beat phase → energy-novelty sections). This
keeps it **deterministic** (same file + params → byte-identical `audiomap`, verified by a hash)
and free of a browser `AudioContext` or heavy WASM. On the reference track it recovers
**≈83.6 BPM / 334 beats** against a known ground truth of ~83 BPM / 336 beats.

### Why rendering is two-stage

Each shot is rendered to a cached intermediate mp4 first, then the intermediates are stitched
(hard cuts via `concat`, section changes via `xfade`) and the song is muxed. This sidesteps an
ffmpeg fragility where `xfade` truncates when fed a live `split`/`overlay` branch, keeps the
total duration frame-exact (so audio never drifts), and makes renders **resumable** — an
unchanged shot is reused across runs.

### Render spec

Defaults live in `DEFAULT_RENDER_SPEC` (`src/lib/mv/types.ts`): 1920×1080, 30 fps, letterbox on,
moderate grain, gentle Ken Burns zoom (capped so contained faces never leave frame), beat pulse.

## Verification harnesses

```bash
npx tsx scripts/mv/probe-analyze.ts <song.f32>   # tempo/beat/section report + determinism
npx tsx scripts/mv/test-timeline.ts              # coverage + beat-provenance + no-user-time checks
npx tsx scripts/mv/test-render.mts [start] [end]  # end-to-end smoke render of a window
```

(These expect local fixtures and are excluded from the app's typecheck.)
