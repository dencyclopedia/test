// WAV (16-bit PCM) writer and chunk stitching. No dependencies.

export interface PcmChunk {
  audio: Float32Array;
  sampleRate: number;
}

/** Linear-interpolation resampler (good enough for stitching mixed-rate chunks). */
export function resample(
  audio: Float32Array,
  from: number,
  to: number,
): Float32Array {
  if (from === to) return audio;
  const n = Math.max(1, Math.round((audio.length * to) / from));
  const out = new Float32Array(n);
  const ratio = (audio.length - 1) / Math.max(1, n - 1);
  for (let i = 0; i < n; i++) {
    const p = i * ratio;
    const i0 = Math.floor(p);
    const i1 = Math.min(audio.length - 1, i0 + 1);
    const f = p - i0;
    out[i] = (audio[i0] ?? 0) * (1 - f) + (audio[i1] ?? 0) * f;
  }
  return out;
}

export interface StitchOptions {
  /** Silence inserted between chunks, in ms (default 120). */
  gapMs?: number;
  /** Crossfade between chunks instead of silence, in ms (default 0 = use the gap). */
  crossfadeMs?: number;
  /** Output rate; defaults to the first chunk's rate. */
  sampleRate?: number;
}

/** Join chunks into one signal with a short silence (or a crossfade) at each join. */
export function stitch(chunks: PcmChunk[], opts: StitchOptions = {}): PcmChunk {
  const first = chunks[0];
  if (!first)
    return { audio: new Float32Array(0), sampleRate: opts.sampleRate ?? 24000 };
  const rate = opts.sampleRate ?? first.sampleRate;
  const gap = Math.round(((opts.gapMs ?? 120) / 1000) * rate);
  const fade = Math.round(((opts.crossfadeMs ?? 0) / 1000) * rate);
  const parts = chunks.map((c) => resample(c.audio, c.sampleRate, rate));

  const total = parts.reduce(
    (n, p, i) =>
      n +
      p.length +
      (i > 0
        ? fade > 0
          ? -Math.min(fade, p.length, parts[i - 1]!.length)
          : gap
        : 0),
    0,
  );
  const out = new Float32Array(Math.max(0, total));
  let pos = 0;
  parts.forEach((p, i) => {
    if (i === 0) {
      out.set(p, 0);
      pos = p.length;
      return;
    }
    if (fade > 0) {
      const f = Math.min(fade, p.length, parts[i - 1]!.length);
      const start = pos - f;
      for (let k = 0; k < f; k++) {
        const t = k / Math.max(1, f - 1);
        out[start + k] = (out[start + k] ?? 0) * (1 - t) + (p[k] ?? 0) * t;
      }
      out.set(p.subarray(f), pos);
      pos += p.length - f;
    } else {
      pos += gap;
      out.set(p, pos);
      pos += p.length;
    }
  });
  return { audio: out, sampleRate: rate };
}

/** Float [-1, 1] to little-endian 16-bit PCM with clamping. */
export function floatToInt16(audio: Float32Array): Int16Array {
  const out = new Int16Array(audio.length);
  for (let i = 0; i < audio.length; i++) {
    const s = Math.max(-1, Math.min(1, audio[i] ?? 0));
    out[i] = s < 0 ? Math.round(s * 0x8000) : Math.round(s * 0x7fff);
  }
  return out;
}

/** Encode mono audio as a 16-bit PCM WAV file. */
export function encodeWav(audio: Float32Array, sampleRate: number): Uint8Array {
  const pcm = floatToInt16(audio);
  const bytes = new Uint8Array(44 + pcm.length * 2);
  const view = new DataView(bytes.buffer);
  const tag = (o: number, s: string) =>
    [...s].forEach((c, i) => view.setUint8(o + i, c.charCodeAt(0)));
  tag(0, "RIFF");
  view.setUint32(4, 36 + pcm.length * 2, true);
  tag(8, "WAVE");
  tag(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  tag(36, "data");
  view.setUint32(40, pcm.length * 2, true);
  for (let i = 0; i < pcm.length; i++)
    view.setInt16(44 + i * 2, pcm[i] ?? 0, true);
  return bytes;
}

/** Decode a mono or stereo 16-bit PCM WAV (stereo is mixed down). Used by tests and uploads. */
export function decodeWav(bytes: Uint8Array): PcmChunk {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const str = (o: number, n: number) =>
    String.fromCharCode(...bytes.subarray(o, o + n));
  if (str(0, 4) !== "RIFF" || str(8, 4) !== "WAVE")
    throw new Error("Not a WAV file");
  let pos = 12;
  let channels = 1;
  let sampleRate = 0;
  let bits = 16;
  while (pos + 8 <= bytes.length) {
    const id = str(pos, 4);
    const size = view.getUint32(pos + 4, true);
    if (id === "fmt ") {
      channels = view.getUint16(pos + 10, true);
      sampleRate = view.getUint32(pos + 12, true);
      bits = view.getUint16(pos + 22, true);
    } else if (id === "data") {
      if (bits !== 16) throw new Error("Only 16-bit PCM WAV is supported");
      const frames = Math.floor(
        Math.min(size, bytes.length - pos - 8) / (2 * channels),
      );
      const audio = new Float32Array(frames);
      for (let i = 0; i < frames; i++) {
        let sum = 0;
        for (let c = 0; c < channels; c++)
          sum += view.getInt16(pos + 8 + (i * channels + c) * 2, true);
        audio[i] = sum / channels / 0x8000;
      }
      return { audio, sampleRate };
    }
    pos += 8 + size + (size % 2);
  }
  throw new Error("WAV has no data chunk");
}
