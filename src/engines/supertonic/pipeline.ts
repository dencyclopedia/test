// Supertonic 3 inference: duration predictor, text encoder, an N-step flow-matching vector
// estimator and a vocoder, run with ONNX Runtime. Ported from the model's sample code (MIT,
// Supertone Inc.). The runtime is injected so the maths can be unit-tested without a browser.
import {
  durationFactor,
  encodeText,
  preprocessText,
  type SupertonicLang,
} from "./text";

export interface TensorLike {
  readonly data: ArrayLike<number | bigint>;
  readonly dims: readonly number[];
}
export interface SessionLike {
  run(feeds: Record<string, TensorLike>): Promise<Record<string, TensorLike>>;
}
export interface OrtLike {
  Tensor: new (
    type: "float32" | "int64",
    data: Float32Array | BigInt64Array,
    dims: number[],
  ) => TensorLike;
}

export interface Sessions {
  durationPredictor: SessionLike;
  textEncoder: SessionLike;
  vectorEstimator: SessionLike;
  vocoder: SessionLike;
}

export interface TtsConfig {
  ae: { sample_rate: number; base_chunk_size: number };
  ttl: { latent_dim: number; chunk_compress_factor: number };
}

export interface StyleJson {
  style_ttl: { data: unknown; dims: number[]; type?: string };
  style_dp: { data: unknown; dims: number[]; type?: string };
}
export interface Style {
  ttl: TensorLike;
  dp: TensorLike;
}

export function styleTensors(ort: OrtLike, json: StyleJson): Style {
  const mk = (t: StyleJson["style_ttl"]) =>
    new ort.Tensor(
      "float32",
      Float32Array.from((t.data as number[]).flat(Infinity)),
      t.dims,
    );
  return { ttl: mk(json.style_ttl), dp: mk(json.style_dp) };
}

/** Standard normal noise from a uniform source (Box-Muller). */
export function gaussian(rand: () => number): number {
  const u1 = Math.max(rand(), 1e-12);
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * rand());
}

/** Latent frames needed for `seconds` of audio, and the mask that zeroes the padding. */
export function latentShape(
  seconds: number,
  cfg: TtsConfig,
): { frames: number; dim: number } {
  const chunk = cfg.ae.base_chunk_size * cfg.ttl.chunk_compress_factor;
  const samples = seconds * cfg.ae.sample_rate;
  return {
    frames: Math.floor((samples + chunk - 1) / chunk),
    dim: cfg.ttl.latent_dim * cfg.ttl.chunk_compress_factor,
  };
}

export interface SynthOptions {
  lang: SupertonicLang;
  /** Flow-matching steps (the sample UI offers 2..16, default 8). */
  steps: number;
  speed: number;
  /** Uniform random source; inject a seeded one for repeatable output. */
  rand?: () => number;
}

export interface SynthResult {
  audio: Float32Array;
  sampleRate: number;
  seconds: number;
}

export async function synthesize(
  ort: OrtLike,
  s: Sessions,
  cfg: TtsConfig,
  indexer: ArrayLike<number | null | undefined>,
  style: Style,
  text: string,
  o: SynthOptions,
): Promise<SynthResult> {
  const rand = o.rand ?? Math.random;
  const { ids, unsupported } = encodeText(
    indexer,
    preprocessText(text, o.lang),
  );
  if (unsupported.length)
    throw new Error(
      `Unsupported characters: ${unsupported.map((c) => `"${c}"`).join(", ")}`,
    );

  const n = ids.length;
  const textIds = new ort.Tensor(
    "int64",
    BigInt64Array.from(ids, (x) => BigInt(x)),
    [1, n],
  );
  const textMask = new ort.Tensor("float32", new Float32Array(n).fill(1), [
    1,
    1,
    n,
  ]);

  const dp = await s.durationPredictor.run({
    text_ids: textIds,
    style_dp: style.dp,
    text_mask: textMask,
  });
  const seconds = Number(dp["duration"]!.data[0]) * durationFactor(o.speed);

  const enc = await s.textEncoder.run({
    text_ids: textIds,
    style_ttl: style.ttl,
    text_mask: textMask,
  });
  const textEmb = enc["text_emb"]!;

  const { frames, dim } = latentShape(seconds, cfg);
  const wavLen = Math.floor(seconds * cfg.ae.sample_rate);
  const chunk = cfg.ae.base_chunk_size * cfg.ttl.chunk_compress_factor;
  const valid = Math.floor((wavLen + chunk - 1) / chunk);
  const latent = new Float32Array(dim * frames);
  for (let d = 0; d < dim; d++)
    for (let t = 0; t < valid && t < frames; t++)
      latent[d * frames + t] = gaussian(rand);
  const latentMask = new Float32Array(frames);
  for (let t = 0; t < valid && t < frames; t++) latentMask[t] = 1;
  const maskTensor = new ort.Tensor("float32", latentMask, [1, 1, frames]);

  const total = new ort.Tensor("float32", Float32Array.of(o.steps), [1]);
  for (let step = 0; step < o.steps; step++) {
    const r = await s.vectorEstimator.run({
      noisy_latent: new ort.Tensor("float32", latent, [1, dim, frames]),
      text_emb: textEmb,
      style_ttl: style.ttl,
      text_mask: textMask,
      latent_mask: maskTensor,
      total_step: total,
      current_step: new ort.Tensor("float32", Float32Array.of(step), [1]),
    });
    latent.set(r["denoised_latent"]!.data as Float32Array);
  }

  const voc = await s.vocoder.run({
    latent: new ort.Tensor("float32", latent, [1, dim, frames]),
  });
  const wav = voc["wav_tts"]!.data as Float32Array;
  return {
    audio: wav.slice(0, wavLen),
    sampleRate: cfg.ae.sample_rate,
    seconds,
  };
}
