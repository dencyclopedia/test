// A fake engine for the UI and end-to-end tests: simulated download progress and sine-based audio
// (one tone per word, pitch from the word and the voice). Deterministic, fast, no network.
import type {
  Adapter,
  AudioChunk,
  Capabilities,
  LoadOptions,
  LoadResult,
  SpeakRequest,
} from "../../core/adapter";
import { prepareChunks } from "../../core/chunker";
import { splitWords } from "../../core/timing";
import { normalize } from "../../core/normalize";

export interface FakeOptions {
  /** Pretend the browser has no WebGPU. */
  webgpu?: boolean;
  /** Simulated download time in ms. */
  downloadMs?: number;
  /** Simulated model size in bytes (progress total). */
  modelBytes?: number;
  /** Delay before each chunk is produced, in ms. */
  chunkDelayMs?: number;
  /** load() fails with this reason. */
  failLoad?: "download-failed" | "out-of-memory" | "gpu-selfcheck-failed";
  /** speak() throws after this many chunks. */
  failSpeakAfter?: number;
  /** Produce silence (to exercise the self-check). */
  silent?: boolean;
  /** Report exact word timings, as an engine like Phonon would. */
  words?: boolean;
}

export const FAKE_SAMPLE_RATE = 24000;

const hash = (s: string) =>
  [...s].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7);
const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve) => {
    if (ms <= 0 || signal?.aborted) return resolve();
    const t = setTimeout(resolve, ms);
    signal?.addEventListener("abort", () => (clearTimeout(t), resolve()), {
      once: true,
    });
  });

/** Seconds each spoken word takes in `synthesizeFake` (tone plus the gap after it). */
export function fakeWordSpans(
  spoken: string,
  speed = 1,
): { t0: number; t1: number }[] {
  let t = 0;
  return spoken
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => {
      const dur = (0.09 + 0.055 * w.length) / speed;
      const span = { t0: t, t1: t + dur + 0.06 / speed };
      t = span.t1;
      return span;
    });
}

/** Audio for one chunk: a tone per word with short silences between words. */
export function synthesizeFake(
  spoken: string,
  voiceId: string,
  speed = 1,
): Float32Array {
  const rate = FAKE_SAMPLE_RATE;
  const base = 140 + (hash(voiceId) % 120); // 140..259 Hz per voice
  const words = spoken.split(/\s+/).filter(Boolean);
  const parts: Float32Array[] = [];
  for (const w of words) {
    const dur = (0.09 + 0.055 * w.length) / speed;
    const n = Math.max(1, Math.round(dur * rate));
    const freq = base * (1 + ((hash(w) % 7) - 3) * 0.06);
    const tone = new Float32Array(n);
    const fade = Math.min(n / 2, 0.015 * rate);
    for (let i = 0; i < n; i++) {
      const env = Math.min(1, i / fade, (n - i) / fade);
      tone[i] =
        0.3 *
        env *
        (Math.sin((2 * Math.PI * freq * i) / rate) +
          0.4 * Math.sin((4 * Math.PI * freq * i) / rate));
    }
    parts.push(tone, new Float32Array(Math.round((0.06 / speed) * rate)));
  }
  const out = new Float32Array(parts.reduce((n, p) => n + p.length, 0));
  let pos = 0;
  for (const p of parts) {
    out.set(p, pos);
    pos += p.length;
  }
  return out;
}

export class FakeAdapter implements Adapter {
  readonly limits = { maxChars: 200 };
  private disposed = false;
  private loaded = false;

  constructor(private readonly opts: FakeOptions = {}) {}

  async capabilities(): Promise<Capabilities> {
    return { webgpu: this.opts.webgpu ?? true, wasm: true };
  }

  async load({ device, onProgress, signal }: LoadOptions): Promise<LoadResult> {
    const caps = await this.capabilities();
    if (!caps[device])
      return {
        ok: false,
        reason: "unsupported",
        detail: `${device} is not available`,
      };
    const total = this.opts.modelBytes ?? 40_000_000;
    const steps = 10;
    for (let i = 1; i <= steps; i++) {
      if (signal?.aborted) return { ok: false, reason: "cancelled" };
      await sleep((this.opts.downloadMs ?? 400) / steps, signal);
      if (signal?.aborted) return { ok: false, reason: "cancelled" };
      if (this.opts.failLoad === "download-failed" && i === 6)
        return {
          ok: false,
          reason: "download-failed",
          detail: "Simulated network error",
        };
      onProgress(Math.round((total * i) / steps), total);
    }
    // A GPU self-check can only fail on the GPU path; the processor path then works.
    if (
      this.opts.failLoad &&
      !(this.opts.failLoad === "gpu-selfcheck-failed" && device === "wasm")
    )
      return { ok: false, reason: this.opts.failLoad };
    this.loaded = true;
    return { ok: true, device };
  }

  async speak(
    req: SpeakRequest,
    onChunk: (c: AudioChunk) => void,
  ): Promise<void> {
    if (this.disposed) throw new Error("Adapter is disposed");
    if (!this.loaded) throw new Error("Model is not loaded");
    const speed =
      typeof req.settings["speed"] === "number"
        ? (req.settings["speed"] as number)
        : 1;
    const chunks = prepareChunks(req.text, (t) => normalize(t, "en"), {
      maxChars: this.limits.maxChars,
    });
    for (const c of chunks) {
      if (req.signal.aborted) return;
      await sleep(this.opts.chunkDelayMs ?? 30, req.signal);
      if (req.signal.aborted) return;
      if (
        this.opts.failSpeakAfter !== undefined &&
        c.index >= this.opts.failSpeakAfter
      )
        throw new Error("Simulated synthesis failure");
      const audio = this.opts.silent
        ? new Float32Array(Math.round(FAKE_SAMPLE_RATE * 0.5))
        : synthesizeFake(c.spoken, req.voiceId, speed);
      const spans =
        this.opts.words && !this.opts.silent
          ? fakeWordSpans(c.spoken, speed)
          : null;
      const orig = splitWords(c.text, c.start);
      const words =
        spans && spans.length === orig.length
          ? orig.map((w, i) => ({
              start: w.start,
              end: w.end,
              t0: spans[i]!.t0,
              t1: spans[i]!.t1,
            }))
          : undefined;
      onChunk({
        index: c.index,
        total: c.total,
        text: c.text,
        start: c.start,
        end: c.end,
        audio,
        sampleRate: FAKE_SAMPLE_RATE,
        ...(words ? { words } : {}),
      });
    }
  }

  dispose(): void {
    this.disposed = true;
    this.loaded = false;
  }
}
