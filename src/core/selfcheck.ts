// Generic audio sanity check (PLAN.md §5.5 step 3): is this plausibly speech, or is the GPU
// path producing garbage? Scores silence, NaN/Inf, clipping, implausible length and noise.

export type SelfCheckReason =
  "empty" | "nan" | "silent" | "clipped" | "too-short" | "too-long" | "noise";

export interface SelfCheckMetrics {
  durationSec: number;
  peak: number;
  rms: number;
  clippedFraction: number;
  nonFinite: number;
  /** Mean spectral flatness over active frames: ~0.5+ for white noise, < 0.1 for speech. */
  flatness: number;
}

export interface SelfCheckResult {
  ok: boolean;
  reasons: SelfCheckReason[];
  metrics: SelfCheckMetrics;
}

export interface SelfCheckOptions {
  /** Characters of the text that was spoken, for the length check. Omit to skip it. */
  chars?: number;
  silentRms?: number;
  clipFraction?: number;
  noiseFlatness?: number;
}

const FRAME = 512;
const HOP = 256;

/** In-place iterative radix-2 FFT. */
function fft(re: Float64Array, im: Float64Array): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j]!, re[i]!];
      [im[i], im[j]] = [im[j]!, im[i]!];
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
        const a = i + k;
        const b = a + len / 2;
        const xr = re[b]! * cr - im[b]! * ci;
        const xi = re[b]! * ci + im[b]! * cr;
        re[b] = re[a]! - xr;
        im[b] = im[a]! - xi;
        re[a] = re[a]! + xr;
        im[a] = im[a]! + xi;
        [cr, ci] = [cr * wr - ci * wi, cr * wi + ci * wr];
      }
    }
  }
}

function meanFlatness(audio: Float32Array, globalRms: number): number {
  const re = new Float64Array(FRAME);
  const im = new Float64Array(FRAME);
  const win = new Float64Array(FRAME).map(
    (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (FRAME - 1)),
  );
  let sum = 0;
  let frames = 0;
  for (let s = 0; s + FRAME <= audio.length; s += HOP) {
    let e = 0;
    for (let i = 0; i < FRAME; i++) e += audio[s + i]! * audio[s + i]!;
    if (Math.sqrt(e / FRAME) < globalRms * 0.3) continue; // skip pauses
    for (let i = 0; i < FRAME; i++) {
      re[i] = audio[s + i]! * win[i]!;
      im[i] = 0;
    }
    fft(re, im);
    let logSum = 0;
    let arith = 0;
    const bins = FRAME / 2;
    for (let k = 1; k < bins; k++) {
      const p = re[k]! * re[k]! + im[k]! * im[k]! + 1e-12;
      logSum += Math.log(p);
      arith += p;
    }
    sum += Math.exp(logSum / (bins - 1)) / (arith / (bins - 1));
    frames++;
  }
  return frames ? sum / frames : 0;
}

export function selfCheck(
  audio: Float32Array,
  sampleRate: number,
  opts: SelfCheckOptions = {},
): SelfCheckResult {
  const { silentRms = 0.003, clipFraction = 0.02, noiseFlatness = 0.3 } = opts;
  let nonFinite = 0;
  let peak = 0;
  let sumSq = 0;
  let clipped = 0;
  for (let i = 0; i < audio.length; i++) {
    const v = audio[i]!;
    if (!Number.isFinite(v)) {
      nonFinite++;
      continue;
    }
    const a = Math.abs(v);
    if (a > peak) peak = a;
    if (a >= 0.99) clipped++;
    sumSq += v * v;
  }
  const n = audio.length - nonFinite;
  const rms = n > 0 ? Math.sqrt(sumSq / n) : 0;
  const durationSec = audio.length / sampleRate;
  const clippedFraction = audio.length ? clipped / audio.length : 0;

  const reasons: SelfCheckReason[] = [];
  if (audio.length === 0) reasons.push("empty");
  if (nonFinite > 0) reasons.push("nan");
  if (audio.length > 0 && nonFinite === 0 && (rms < silentRms || peak < 0.01))
    reasons.push("silent");
  if (clippedFraction > clipFraction) reasons.push("clipped");
  if (opts.chars !== undefined && audio.length > 0) {
    // Speech runs roughly 8 to 25 characters per second; allow generous margins.
    if (durationSec < opts.chars / 40) reasons.push("too-short");
    if (durationSec > opts.chars / 3 + 2) reasons.push("too-long");
  }
  let flatness = 0;
  if (
    reasons.length === 0 ||
    reasons.every(
      (r) => r === "too-short" || r === "too-long" || r === "clipped",
    )
  ) {
    flatness = meanFlatness(audio, rms);
    if (flatness > noiseFlatness) reasons.push("noise");
  }
  return {
    ok: reasons.length === 0,
    reasons,
    metrics: { durationSec, peak, rms, clippedFraction, nonFinite, flatness },
  };
}
