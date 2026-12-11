// Turns an AnalyserNode into numbers for the visuals: overall level (RMS) and N frequency bands.
import { analyserLevels } from "../store";

/** Average the first `usable` bins of a byte frequency spectrum into `bands` values in 0..1. */
export function computeBands(
  freq: ArrayLike<number>,
  bands: number,
  out = new Float32Array(bands),
): Float32Array {
  // Speech energy sits below ~8 kHz; use the lower half of the spectrum, log-ish spaced.
  const usable = Math.max(bands, Math.floor(freq.length / 2));
  for (let b = 0; b < bands; b++) {
    const from = Math.floor(Math.pow(b / bands, 1.6) * usable);
    const to = Math.max(
      from + 1,
      Math.floor(Math.pow((b + 1) / bands, 1.6) * usable),
    );
    let sum = 0;
    for (let i = from; i < to; i++) sum += freq[i] ?? 0;
    out[b] = sum / (to - from) / 255;
  }
  return out;
}

/** RMS of an unsigned-byte time-domain buffer (128 = silence), in 0..1. */
export function computeLevel(time: ArrayLike<number>): number {
  let sum = 0;
  for (let i = 0; i < time.length; i++) {
    const v = ((time[i] ?? 128) - 128) / 128;
    sum += v * v;
  }
  return time.length ? Math.sqrt(sum / time.length) : 0;
}

export interface AnalyserLike {
  fftSize: number;
  readonly frequencyBinCount: number;
  getByteFrequencyData(a: Uint8Array<ArrayBuffer>): void;
  getByteTimeDomainData(a: Uint8Array<ArrayBuffer>): void;
}

/** Read the analyser once into the shared `analyserLevels` object. */
export function sampleAnalyser(node: AnalyserLike): void {
  const freq = new Uint8Array(node.frequencyBinCount);
  const time = new Uint8Array(node.fftSize);
  node.getByteFrequencyData(freq);
  node.getByteTimeDomainData(time);
  analyserLevels.level = computeLevel(time);
  computeBands(freq, analyserLevels.bands.length, analyserLevels.bands);
}

/** Sample every animation frame until the returned function is called. */
export function startAnalyserLoop(
  node: AnalyserLike,
  raf: (cb: () => void) => number = requestAnimationFrame,
  cancel: (id: number) => void = cancelAnimationFrame,
): () => void {
  let id = 0;
  let running = true;
  const tick = () => {
    if (!running) return;
    sampleAnalyser(node);
    id = raf(tick);
  };
  id = raf(tick);
  return () => {
    running = false;
    cancel(id);
    analyserLevels.level = 0;
    analyserLevels.bands.fill(0);
  };
}
