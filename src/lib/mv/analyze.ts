// Stage 2 — beat + section analysis (the spine).
//
// Pure, deterministic DSP on mono PCM. No browser AudioContext, no native
// deps: the song is decoded to PCM by ffmpeg (which the pipeline requires
// anyway) and everything here is plain arithmetic, so the same PCM + params
// always produce a byte-identical AudioMap. That is the determinism gate.
//
// Pipeline: PCM -> STFT magnitude -> half-wave-rectified spectral flux
// (onset strength) -> autocorrelation tempo estimate -> comb-filter beat
// phase -> rigid beat grid -> per-beat RMS energy -> energy-novelty sections
// snapped to downbeats.

import type { AudioMap, Section } from "./types";

const FFT_SIZE = 1024;
const HOP = 512;

// ---- Minimal iterative radix-2 FFT (real input) -------------------------

/** In-place iterative Cooley-Tukey FFT. re/im length must be a power of two. */
function fft(re: Float64Array, im: Float64Array): void {
  const n = re.length;
  // bit-reversal permutation
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const wr = Math.cos(ang);
    const wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1;
      let ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const ur = re[i + k];
        const ui = im[i + k];
        const vr = re[i + k + len / 2] * cr - im[i + k + len / 2] * ci;
        const vi = re[i + k + len / 2] * ci + im[i + k + len / 2] * cr;
        re[i + k] = ur + vr;
        im[i + k] = ui + vi;
        re[i + k + len / 2] = ur - vr;
        im[i + k + len / 2] = ui - vi;
        const ncr = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = ncr;
      }
    }
  }
}

const hann = (() => {
  const w = new Float64Array(FFT_SIZE);
  for (let i = 0; i < FFT_SIZE; i++) {
    w[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (FFT_SIZE - 1));
  }
  return w;
})();

/** Half-wave-rectified spectral flux onset envelope, one value per hop. */
function onsetEnvelope(pcm: Float32Array): { env: Float64Array; frameRate: number } {
  const frames = Math.max(1, Math.floor((pcm.length - FFT_SIZE) / HOP) + 1);
  const env = new Float64Array(frames);
  const re = new Float64Array(FFT_SIZE);
  const im = new Float64Array(FFT_SIZE);
  let prevMag = new Float64Array(FFT_SIZE / 2);
  for (let f = 0; f < frames; f++) {
    const start = f * HOP;
    for (let i = 0; i < FFT_SIZE; i++) {
      re[i] = (pcm[start + i] ?? 0) * hann[i];
      im[i] = 0;
    }
    fft(re, im);
    let flux = 0;
    const mag = new Float64Array(FFT_SIZE / 2);
    for (let k = 0; k < FFT_SIZE / 2; k++) {
      const m = Math.sqrt(re[k] * re[k] + im[k] * im[k]);
      mag[k] = m;
      const d = m - prevMag[k];
      if (d > 0) flux += d;
    }
    env[f] = flux;
    prevMag = mag;
  }
  // Normalise + subtract a local mean to sharpen peaks.
  const frameRate = 22050 / HOP; // placeholder; overwritten by caller SR
  return { env, frameRate };
}

/** Smooth then mean-subtract (local adaptive threshold) to sharpen onsets. */
function sharpen(env: Float64Array): Float64Array {
  const n = env.length;
  const out = new Float64Array(n);
  const win = 16;
  for (let i = 0; i < n; i++) {
    let s = 0;
    let c = 0;
    for (let j = Math.max(0, i - win); j <= Math.min(n - 1, i + win); j++) {
      s += env[j];
      c++;
    }
    out[i] = Math.max(0, env[i] - s / c);
  }
  return out;
}

/**
 * Estimate tempo by autocorrelating the onset envelope, weighted by a broad
 * log-Gaussian prior, then correct obvious octave errors into a musical band.
 */
function estimateTempo(env: Float64Array, frameRate: number): { bpm: number; lagFrames: number } {
  const minBpm = 55;
  const maxBpm = 190;
  const minLag = Math.floor((60 / maxBpm) * frameRate);
  const maxLag = Math.ceil((60 / minBpm) * frameRate);
  // Prior centred at 100 BPM, wide enough not to fight a real 83 BPM peak.
  const priorCenter = 100;
  const priorSigma = 0.55; // in log2 space
  const ac = new Float64Array(maxLag + 1);
  let best = -1;
  let bestLag = minLag;
  for (let lag = minLag; lag <= maxLag; lag++) {
    let a = 0;
    for (let i = 0; i + lag < env.length; i++) a += env[i] * env[i + lag];
    ac[lag] = a;
    const bpm = (60 * frameRate) / lag;
    const w = Math.exp(-0.5 * Math.pow(Math.log2(bpm / priorCenter) / priorSigma, 2));
    const score = a * w;
    if (score > best) {
      best = score;
      bestLag = lag;
    }
  }
  // Parabolic interpolation around the winning lag for sub-frame precision,
  // so an 84 BPM track doesn't quantise to 83.35 at integer lags.
  let refined = bestLag;
  if (bestLag > minLag && bestLag < maxLag) {
    const y0 = ac[bestLag - 1];
    const y1 = ac[bestLag];
    const y2 = ac[bestLag + 1];
    const denom = y0 - 2 * y1 + y2;
    if (denom !== 0) refined = bestLag + (0.5 * (y0 - y2)) / denom;
  }
  const bpm = (60 * frameRate) / refined;
  return { bpm, lagFrames: refined };
}

/** Comb-filter the onset envelope to find the beat phase for a given period. */
function beatPhase(env: Float64Array, lag: number): number {
  let bestPhase = 0;
  let best = -1;
  for (let phase = 0; phase < lag; phase++) {
    let s = 0;
    for (let i = phase; i < env.length; i += lag) s += env[i];
    if (s > best) {
      best = s;
      bestPhase = phase;
    }
  }
  return bestPhase;
}

/** Mean RMS energy over [a,b) samples. */
function rms(pcm: Float32Array, a: number, b: number): number {
  a = Math.max(0, Math.floor(a));
  b = Math.min(pcm.length, Math.floor(b));
  if (b <= a) return 0;
  let s = 0;
  for (let i = a; i < b; i++) s += pcm[i] * pcm[i];
  return Math.sqrt(s / (b - a));
}

/** FNV-1a hash over an array of numbers rounded to a stable precision. */
function hashNumbers(nums: number[]): string {
  let h = 0x811c9dc5;
  for (const n of nums) {
    const q = Math.round(n * 1000); // 1ms / 0.001 precision
    let x = q >>> 0;
    x = (x ^ (q < 0 ? 0x80000000 : 0)) >>> 0;
    for (let b = 0; b < 4; b++) {
      h ^= (x >>> (b * 8)) & 0xff;
      h = Math.imul(h, 0x01000193) >>> 0;
    }
  }
  return h.toString(16).padStart(8, "0");
}

export interface AnalyzeParams {
  /** minimum beats between section boundaries. */
  minSectionBeats: number;
  /** maximum number of sections. */
  maxSections: number;
}

export const DEFAULT_ANALYZE_PARAMS: AnalyzeParams = {
  minSectionBeats: 16,
  maxSections: 8,
};

/**
 * Analyse mono PCM into an AudioMap. Deterministic: identical (pcm, sr, params)
 * -> identical output (verified by the `hash` field).
 */
export function analyze(
  pcm: Float32Array,
  sampleRate: number,
  params: AnalyzeParams = DEFAULT_ANALYZE_PARAMS,
): AudioMap {
  const durationSec = pcm.length / sampleRate;
  const frameRate = sampleRate / HOP;
  const { env: rawEnv } = onsetEnvelope(pcm);
  const env = sharpen(rawEnv);

  const { bpm, lagFrames } = estimateTempo(env, frameRate);
  const phase = beatPhase(env, Math.round(lagFrames));
  const periodSec = lagFrames / frameRate; // fractional for an accurate grid

  // Rigid beat grid from phase + period across the whole song.
  const phaseSec = phase / frameRate;
  const beats: number[] = [];
  for (let t = phaseSec; t < durationSec - periodSec * 0.25; t += periodSec) {
    if (t >= 0) beats.push(Number(t.toFixed(4)));
  }
  // Ensure we start near 0 so the video's first shot is anchored.
  if (beats.length && beats[0] > periodSec * 0.75) {
    beats.unshift(Number((beats[0] - periodSec).toFixed(4)));
  }

  // Per-beat RMS energy (energy of the beat interval), normalised 0..1.
  const rawEnergy: number[] = [];
  for (let i = 0; i < beats.length; i++) {
    const a = beats[i] * sampleRate;
    const b = (i + 1 < beats.length ? beats[i + 1] : durationSec) * sampleRate;
    rawEnergy.push(rms(pcm, a, b));
  }
  const maxE = Math.max(1e-9, ...rawEnergy);
  const beatEnergy = rawEnergy.map((e) => Number((e / maxE).toFixed(4)));

  const sections = segment(beats, beatEnergy, durationSec, params);

  const hash = hashNumbers([
    bpm,
    beats.length,
    ...beats.slice(0, 32),
    ...sections.flatMap((s) => [s.startBeat, s.energy]),
  ]);

  return {
    durationSec: Number(durationSec.toFixed(3)),
    sampleRate,
    bpm: Number(bpm.toFixed(2)),
    beats,
    beatEnergy,
    sections,
    hash,
  };
}

/**
 * Energy-novelty segmentation. Greedily places boundaries at the largest
 * smoothed-energy jumps, keeping a minimum spacing and snapping each boundary
 * to the nearest downbeat (multiple of 4 beats). Deterministic.
 */
function segment(
  beats: number[],
  beatEnergy: number[],
  durationSec: number,
  params: AnalyzeParams,
): Section[] {
  const n = beats.length;
  if (n < params.minSectionBeats * 2) {
    return [makeSection(0, 0, n, beats, beatEnergy, durationSec)];
  }
  // Smooth energy over ~1 bar.
  const smooth = new Float64Array(n);
  const w = 4;
  for (let i = 0; i < n; i++) {
    let s = 0;
    let c = 0;
    for (let j = Math.max(0, i - w); j <= Math.min(n - 1, i + w); j++) {
      s += beatEnergy[j];
      c++;
    }
    smooth[i] = s / c;
  }
  // Novelty = absolute derivative of smoothed energy.
  const novelty: { beat: number; v: number }[] = [];
  for (let i = 1; i < n; i++) novelty.push({ beat: i, v: Math.abs(smooth[i] - smooth[i - 1]) });
  novelty.sort((a, b) => b.v - a.v);

  const bounds: number[] = [];
  const snap = (b: number) => Math.round(b / 4) * 4; // nearest downbeat
  for (const cand of novelty) {
    if (bounds.length >= params.maxSections - 1) break;
    const b = snap(cand.beat);
    if (b <= 0 || b >= n) continue;
    if (bounds.every((x) => Math.abs(x - b) >= params.minSectionBeats) && b >= params.minSectionBeats && n - b >= params.minSectionBeats) {
      bounds.push(b);
    }
  }
  bounds.sort((a, b) => a - b);

  const edges = [0, ...bounds, n];
  const sections: Section[] = [];
  for (let i = 0; i < edges.length - 1; i++) {
    sections.push(makeSection(i, edges[i], edges[i + 1], beats, beatEnergy, durationSec));
  }
  return sections;
}

function makeSection(
  index: number,
  startBeat: number,
  endBeat: number,
  beats: number[],
  beatEnergy: number[],
  durationSec: number,
): Section {
  const startSec = beats[startBeat] ?? 0;
  const endSec = endBeat < beats.length ? beats[endBeat] : durationSec;
  let s = 0;
  for (let i = startBeat; i < endBeat; i++) s += beatEnergy[i] ?? 0;
  const energy = endBeat > startBeat ? s / (endBeat - startBeat) : 0;
  return {
    index,
    startSec: Number(startSec.toFixed(3)),
    endSec: Number(endSec.toFixed(3)),
    startBeat,
    endBeat,
    energy: Number(energy.toFixed(4)),
  };
}
