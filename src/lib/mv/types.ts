// Shared types for the "For Prophet MV" beat-synced music-video assembler.
// Every stage (analysis / timeline / render) is an independently checkable
// component, so the data that flows between them is typed here in one place.

export type AssetKind = "still" | "clip";

/**
 * One input file. Classified only as still/clip and tagged with its bucket
 * (its parent folder name — e.g. drive, festival, club, crowd, bonfire, beach,
 * portrait, spiritual). There is NO user-supplied time on an asset: all timing
 * is derived from the audio.
 */
export interface Asset {
  /** Absolute path on disk inside the session workdir. */
  path: string;
  /** Original filename as uploaded. */
  name: string;
  kind: AssetKind;
  /** Scene bucket = parent folder name. Drives the edit arc. */
  bucket: string;
  /** Clip duration in seconds (undefined for stills). */
  durationSec?: number;
  /** Pixel dimensions if known. */
  width?: number;
  height?: number;
  bytes: number;
}

/** Result of scanning the upload folder. */
export interface Manifest {
  assets: Asset[];
  songPath: string;
  songName: string;
  songDurationSec: number;
}

/** A detected musical section, snapped to the beat grid. */
export interface Section {
  index: number;
  startSec: number;
  endSec: number;
  startBeat: number;
  endBeat: number;
  /** Mean RMS energy of the section, normalised 0..1 across the song. */
  energy: number;
}

/** The song's rhythmic spine — the output of Stage 2 analysis. */
export interface AudioMap {
  durationSec: number;
  sampleRate: number;
  /** Estimated tempo in beats per minute. */
  bpm: number;
  /** Beat times in seconds (rigid grid derived from bpm + phase). */
  beats: number[];
  /** Per-beat RMS energy, normalised 0..1 (same length as beats). */
  beatEnergy: number[];
  sections: Section[];
  /**
   * A stable fingerprint of the analysis inputs+params. Re-running analysis on
   * the same PCM with the same params yields the same hash — the determinism
   * gate from the spec.
   */
  hash: string;
}

export type ShotTreatment = "kenburns" | "clip";

/** A single span of the finished video. Every boundary comes from the audiomap. */
export interface Shot {
  index: number;
  startSec: number;
  endSec: number;
  /** Index into Manifest.assets. */
  assetIndex: number;
  treatment: ShotTreatment;
  /** For clips: where in the source clip this shot starts (seconds). */
  sourceInSec: number;
  /** True when this shot begins on a section boundary (gets a crossfade in). */
  crossfadeIn: boolean;
  /** Section index this shot lives in (drives pulse strength + pacing). */
  section: number;
}

export interface Timeline {
  durationSec: number;
  fps: number;
  width: number;
  height: number;
  shots: Shot[];
  /** Non-fatal notes surfaced to the architect (e.g. asset re-use counts). */
  notes: string[];
}

export interface RenderSpec {
  width: number;
  height: number;
  fps: number;
  letterbox: boolean;
  grain: number; // 0..1 intensity
  crossfadeSec: number;
  /** kenburns max zoom (1.0 = none). Kept low so contained faces never crop. */
  kenBurnsZoom: number;
  /** beat pulse amplitude (0 = off). */
  pulse: number;
}

export const DEFAULT_RENDER_SPEC: RenderSpec = {
  width: 1920,
  height: 1080,
  fps: 30,
  letterbox: true,
  grain: 0.4,
  crossfadeSec: 0.6,
  kenBurnsZoom: 1.08,
  pulse: 0.04,
};
