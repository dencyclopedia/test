// Supertonic 3 adapter: downloads the four ONNX models once (verified, cached), runs them with
// ONNX Runtime Web on WebGPU or WASM (single thread, no cross-origin isolation) and streams one
// audio chunk per piece of text.
import type {
  Adapter,
  AudioChunk,
  Capabilities,
  LoadOptions,
  LoadResult,
  SpeakRequest,
} from "../../core/adapter";
import { prepareChunks } from "../../core/chunker";
import { normalize } from "../../core/normalize";
import { selfCheck } from "../../core/selfcheck";
import { ModelStore, IntegrityError } from "../../core/storage";
import { SUPERTONIC_FILES, type ManifestFile } from "./manifest";
import {
  styleTensors,
  synthesize,
  type OrtLike,
  type SessionLike,
  type Sessions,
  type Style,
  type StyleJson,
  type TtsConfig,
} from "./pipeline";
import { SUPERTONIC_LANGS, maxCharsFor, type SupertonicLang } from "./text";

/** The subset of onnxruntime-web the adapter uses. */
export interface OrtRuntime extends OrtLike {
  InferenceSession: {
    create(
      model: Uint8Array,
      options: {
        executionProviders: string[];
        graphOptimizationLevel?: string;
      },
    ): Promise<SessionLike & { release?(): Promise<void> }>;
  };
}

export interface SupertonicDeps {
  /** Loads the runtime for a device (lets the worker pick the WebGPU or WASM build). */
  loadRuntime(device: "webgpu" | "wasm"): Promise<OrtRuntime>;
  /** Where the files live; the file path from the manifest is appended. */
  baseUrl: string;
  hasWebGPU(): boolean;
  store?: ModelStore;
}

const SESSION_FILES = {
  durationPredictor: "onnx/duration_predictor.onnx",
  textEncoder: "onnx/text_encoder.onnx",
  vectorEstimator: "onnx/vector_estimator.onnx",
  vocoder: "onnx/vocoder.onnx",
} as const;

const find = (file: string): ManifestFile => {
  const f = SUPERTONIC_FILES.find((x) => x.file === file);
  if (!f) throw new Error(`Unknown Supertonic file ${file}`);
  return f;
};

export class SupertonicAdapter implements Adapter {
  readonly limits = { maxChars: 300 };
  private readonly store: ModelStore;
  private ort: OrtRuntime | null = null;
  private sessions: Sessions | null = null;
  private cfg: TtsConfig | null = null;
  private indexer: number[] | null = null;
  private readonly styles = new Map<string, Style>();
  private disposed = false;

  constructor(private readonly deps: SupertonicDeps) {
    this.store = deps.store ?? new ModelStore();
  }

  async capabilities(): Promise<Capabilities> {
    return { webgpu: this.deps.hasWebGPU(), wasm: true };
  }

  private url(file: string) {
    return `${this.deps.baseUrl}/${file}`;
  }

  private async fetchFile(
    file: string,
    signal?: AbortSignal,
    onProgress?: (n: number) => void,
  ) {
    const m = find(file);
    let last = 0;
    const r = await this.store.fetchModel(this.url(file), {
      bytes: m.bytes,
      sha256: m.sha256,
      ...(signal ? { signal } : {}),
      onProgress: (loaded) => {
        onProgress?.(loaded - last);
        last = loaded;
      },
    });
    return r.data;
  }

  async load({ device, onProgress, signal }: LoadOptions): Promise<LoadResult> {
    const caps = await this.capabilities();
    if (!caps[device])
      return {
        ok: false,
        reason: "unsupported",
        detail: `${device} is not available`,
      };
    const needed = [
      ...Object.values(SESSION_FILES),
      "onnx/tts.json",
      "onnx/unicode_indexer.json",
    ];
    const total = needed.reduce((n, f) => n + find(f).bytes, 0);
    let loaded = 0;
    const bump = (n: number) => {
      loaded += n;
      onProgress(Math.min(loaded, total), total);
    };
    try {
      const data = new Map<string, ArrayBuffer>();
      for (const f of needed) {
        if (signal?.aborted) return { ok: false, reason: "cancelled" };
        data.set(f, await this.fetchFile(f, signal, bump));
      }
      this.cfg = JSON.parse(
        new TextDecoder().decode(data.get("onnx/tts.json")!),
      ) as TtsConfig;
      this.indexer = JSON.parse(
        new TextDecoder().decode(data.get("onnx/unicode_indexer.json")!),
      ) as number[];

      const ort = await this.deps.loadRuntime(device);
      const make = async (f: string) =>
        ort.InferenceSession.create(new Uint8Array(data.get(f)!), {
          executionProviders: [device],
          graphOptimizationLevel: "all",
        });
      this.sessions = {
        durationPredictor: await make(SESSION_FILES.durationPredictor),
        textEncoder: await make(SESSION_FILES.textEncoder),
        vectorEstimator: await make(SESSION_FILES.vectorEstimator),
        vocoder: await make(SESSION_FILES.vocoder),
      };
      this.ort = ort;

      if (device === "webgpu") {
        const probe = "Hello there, this is a short test.";
        const r = await this.run(probe, "F1", "en", 5, 1);
        const check = selfCheck(r.audio, r.sampleRate, { chars: probe.length });
        if (!check.ok)
          return {
            ok: false,
            reason: "gpu-selfcheck-failed",
            detail: check.reasons.join(", "),
          };
      }
      return { ok: true, device };
    } catch (e) {
      if (signal?.aborted) return { ok: false, reason: "cancelled" };
      const detail = e instanceof Error ? e.message : String(e);
      if (e instanceof IntegrityError || /download|HTTP|fetch/i.test(detail))
        return { ok: false, reason: "download-failed", detail };
      if (/memory|allocation|alloc/i.test(detail))
        return { ok: false, reason: "out-of-memory", detail };
      throw e;
    }
  }

  private async style(voiceId: string, signal?: AbortSignal): Promise<Style> {
    const hit = this.styles.get(voiceId);
    if (hit) return hit;
    const file = `voice_styles/${voiceId}.json`;
    find(file); // throws for an unknown voice
    const buf = await this.fetchFile(file, signal);
    const s = styleTensors(
      this.ort!,
      JSON.parse(new TextDecoder().decode(buf)) as StyleJson,
    );
    this.styles.set(voiceId, s);
    return s;
  }

  private async run(
    text: string,
    voiceId: string,
    lang: SupertonicLang,
    steps: number,
    speed: number,
    signal?: AbortSignal,
  ) {
    return synthesize(
      this.ort!,
      this.sessions!,
      this.cfg!,
      this.indexer!,
      await this.style(voiceId, signal),
      text,
      { lang, steps, speed },
    );
  }

  async speak(
    req: SpeakRequest,
    onChunk: (c: AudioChunk) => void,
  ): Promise<void> {
    if (this.disposed) throw new Error("Adapter is disposed");
    if (!this.sessions) throw new Error("Model is not loaded");
    const s = req.settings;
    const lang = (SUPERTONIC_LANGS as readonly string[]).includes(
      String(s["language"]),
    )
      ? (s["language"] as SupertonicLang)
      : "en";
    const speed = typeof s["speed"] === "number" ? s["speed"] : 1;
    const steps =
      typeof s["steps"] === "number"
        ? Math.min(16, Math.max(2, Math.round(s["steps"])))
        : 8;
    const chunks = prepareChunks(req.text, (t) => normalize(t, lang), {
      maxChars: Math.min(this.limits.maxChars, maxCharsFor(lang)),
    });
    for (const c of chunks) {
      if (req.signal.aborted) return;
      const r = await this.run(
        c.spoken,
        req.voiceId,
        lang,
        steps,
        speed,
        req.signal,
      );
      if (req.signal.aborted) return;
      onChunk({
        index: c.index,
        total: c.total,
        text: c.text,
        start: c.start,
        end: c.end,
        audio: r.audio,
        sampleRate: r.sampleRate,
      });
    }
  }

  dispose(): void {
    this.disposed = true;
    this.sessions = null;
    this.styles.clear();
  }
}
