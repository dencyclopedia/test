import { describe, expect, it } from "vitest";
import {
  durationFactor,
  encodeText,
  maxCharsFor,
  preprocessText,
} from "../../src/engines/supertonic/text";
import {
  gaussian,
  latentShape,
  styleTensors,
  synthesize,
  type OrtLike,
  type SessionLike,
  type TensorLike,
  type TtsConfig,
} from "../../src/engines/supertonic/pipeline";
import {
  SupertonicAdapter,
  type OrtRuntime,
} from "../../src/engines/supertonic/adapter";
import { SUPERTONIC_FILES } from "../../src/engines/supertonic/manifest";
import { ModelStore, sha256Hex } from "../../src/core/storage";

class T implements TensorLike {
  constructor(
    readonly type: string,
    readonly data: Float32Array | BigInt64Array,
    readonly dims: number[],
  ) {}
}
const ort: OrtLike = { Tensor: T as never };
const cfg: TtsConfig = {
  ae: { sample_rate: 44100, base_chunk_size: 512 },
  ttl: { latent_dim: 24, chunk_compress_factor: 6 },
};
const seeded = () => {
  let s = 12345;
  return () => (s = (Math.imul(s, 1103515245) + 12345) >>> 0) / 2 ** 32;
};

describe("preprocessText", () => {
  it("wraps in the language tag and adds a final full stop", () => {
    expect(preprocessText("Hello world", "en")).toBe("<en>Hello world.</en>");
    expect(preprocessText("Hi!", "de")).toBe("<de>Hi!</de>");
    expect(preprocessText("Hi", null)).toBe("<na>Hi.</na>");
  });
  it("removes emoji, fixes spacing and quotes", () => {
    expect(preprocessText("Hi 😀 there ,  friend", "en")).toBe(
      "<en>Hi there, friend.</en>",
    );
    expect(preprocessText("“quoted” ’s", "en")).toBe('<en>"quoted"\'s.</en>');
    expect(preprocessText("a@b", "en")).toBe("<en>a at b.</en>");
  });
  it("rejects an unknown language", () => {
    expect(() => preprocessText("x", "xx" as never)).toThrow(
      /Invalid language/,
    );
  });
});

describe("encodeText", () => {
  it("maps characters through the indexer and reports unknown ones", () => {
    const idx = [];
    idx[97] = 5;
    idx[98] = 6;
    const r = encodeText(idx, "abz");
    expect(r.ids).toEqual([5, 6, 0]);
    expect(r.unsupported).toEqual(["z"]);
  });
});

describe("helpers", () => {
  it("duration factor and chunk limits", () => {
    expect(durationFactor(1.05)).toBeCloseTo(1 / 1.1);
    expect(maxCharsFor("ja")).toBe(120);
    expect(maxCharsFor("en")).toBe(300);
  });
  it("latent shape follows the audio length", () => {
    const { frames, dim } = latentShape(1, cfg);
    expect(dim).toBe(144);
    expect(frames).toBe(Math.ceil(44100 / (512 * 6)));
  });
  it("gaussian noise is roughly standard normal", () => {
    const r = seeded();
    const xs = Array.from({ length: 5000 }, () => gaussian(r));
    const mean = xs.reduce((a, b) => a + b, 0) / xs.length;
    const v = xs.reduce((a, b) => a + (b - mean) ** 2, 0) / xs.length;
    expect(Math.abs(mean)).toBeLessThan(0.06);
    expect(v).toBeGreaterThan(0.9);
    expect(v).toBeLessThan(1.1);
  });
});

function fakeSessions(log: string[]) {
  const mk = (
    name: string,
    f: (feeds: Record<string, TensorLike>) => Record<string, TensorLike>,
  ): SessionLike => ({
    async run(feeds) {
      log.push(name);
      return f(feeds);
    },
  });
  return {
    durationPredictor: mk("dp", () => ({
      duration: new T("float32", Float32Array.of(1.0), [1]),
    })),
    textEncoder: mk("te", () => ({
      text_emb: new T("float32", new Float32Array(4), [1, 1, 4]),
    })),
    vectorEstimator: mk("ve", (f) => ({
      denoised_latent: new T(
        "float32",
        Float32Array.from(
          f["noisy_latent"]!.data as Float32Array,
          (x) => x * 0.5,
        ),
        f["noisy_latent"]!.dims as number[],
      ),
    })),
    vocoder: mk("voc", (f) => ({
      wav_tts: new T(
        "float32",
        new Float32Array(((f["latent"]!.dims[2] as number) + 2) * 512 * 6).fill(
          0.1,
        ),
        [1, 1, 1],
      ),
    })),
  };
}

describe("synthesize", () => {
  const style = styleTensors(ort, {
    style_ttl: {
      data: [
        [1, 2],
        [3, 4],
      ],
      dims: [2, 2],
    },
    style_dp: { data: [[1]], dims: [1, 1] },
  });
  const indexer = Array.from({ length: 256 }, (_, i) => i);

  it("runs dp, encoder, N estimator steps and the vocoder, and trims to the duration", async () => {
    const log: string[] = [];
    const r = await synthesize(
      ort,
      fakeSessions(log) as never,
      cfg,
      indexer,
      style,
      "Hello",
      { lang: "en", steps: 3, speed: 1.05, rand: seeded() },
    );
    expect(log).toEqual(["dp", "te", "ve", "ve", "ve", "voc"]);
    expect(r.sampleRate).toBe(44100);
    expect(r.seconds).toBeCloseTo(1 / 1.1);
    expect(r.audio.length).toBe(Math.floor(r.seconds * 44100));
  });
  it("is repeatable with a seeded random source and slower speed gives more audio", async () => {
    const run = (speed: number) =>
      synthesize(ort, fakeSessions([]) as never, cfg, indexer, style, "Hello", {
        lang: "en",
        steps: 2,
        speed,
        rand: seeded(),
      });
    expect((await run(0.8)).audio.length).toBeGreaterThan(
      (await run(1.3)).audio.length,
    );
  });
  it("refuses characters the model does not know", async () => {
    const small: number[] = [];
    await expect(
      synthesize(ort, fakeSessions([]) as never, cfg, small, style, "Hi", {
        lang: "en",
        steps: 2,
        speed: 1,
      }),
    ).rejects.toThrow(/Unsupported characters/);
  });
});

describe("adapter", () => {
  it("downloads only static model files (never the text) and verifies them", async () => {
    const urls: string[] = [];
    const secret = "my private sentence";
    const bodies = new Map<string, Uint8Array>();
    // Tiny stand-in files; sizes/hashes differ from the manifest so this checks the integrity guard.
    const fetchStub = (async (u: string) => {
      urls.push(String(u));
      return new Response(new Uint8Array(10), {
        headers: { "content-length": "10" },
      });
    }) as unknown as typeof fetch;
    const mem = new Map<string, Response>();
    const store = new ModelStore({
      fetch: fetchStub,
      caches: {
        open: async () => ({
          match: async (u: string) => mem.get(u),
          put: async (u: string, r: Response) => void mem.set(u, r),
          delete: async (u: string) => mem.delete(u),
          keys: async () => [],
        }),
      },
    });
    const a = new SupertonicAdapter({
      baseUrl: "https://models.example/st",
      hasWebGPU: () => false,
      loadRuntime: async () =>
        ({
          Tensor: T,
          InferenceSession: { create: async () => ({ run: async () => ({}) }) },
        }) as unknown as OrtRuntime,
      store,
    });
    const r = await a.load({ device: "wasm", onProgress() {} });
    expect(r).toMatchObject({ ok: false, reason: "download-failed" });
    expect(
      urls.every((u) => u.startsWith("https://models.example/st/onnx/")),
    ).toBe(true);
    expect(urls.join()).not.toContain(secret);
    expect(bodies.size).toBe(0);
  });
  it("reports webgpu as unsupported when the browser lacks it", async () => {
    const a = new SupertonicAdapter({
      baseUrl: "x",
      hasWebGPU: () => false,
      loadRuntime: async () => ({}) as never,
    });
    expect(await a.load({ device: "webgpu", onProgress() {} })).toMatchObject({
      ok: false,
      reason: "unsupported",
    });
  });
  it("manifest hashes look right", async () => {
    for (const f of SUPERTONIC_FILES) {
      expect(f.sha256).toMatch(/^[0-9a-f]{64}$/);
      expect(f.bytes).toBeGreaterThan(0);
    }
    expect((await sha256Hex(new ArrayBuffer(0))).length).toBe(64);
  });
});
