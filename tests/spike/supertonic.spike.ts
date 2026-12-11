// Manual spike run (not part of `pnpm test`): real weights, real ONNX Runtime (WASM, in Node),
// from .models/supertonic-3. Run: pnpm exec vitest run --config vitest.spike.config.ts
import { readFile, writeFile } from "node:fs/promises";
import { performance } from "node:perf_hooks";
import { it, expect } from "vitest";
import * as ort from "onnxruntime-web/wasm";
import {
  SupertonicAdapter,
  type OrtRuntime,
} from "../../src/engines/supertonic/adapter";
import { ModelStore } from "../../src/core/storage";
import { selfCheck } from "../../src/core/selfcheck";
import { encodeWav } from "../../src/core/audio/wav";

const ROOT = ".models/supertonic-3";
const mem = new Map<string, Response>();
const caches = {
  open: async () => ({
    match: async (u: string) => mem.get(u)?.clone(),
    put: async (u: string, r: Response) => void mem.set(u, r),
    delete: async (u: string) => mem.delete(u),
    keys: async () => [...mem.keys()].map((url) => ({ url })),
  }),
};
const diskFetch = (async (url: string) => {
  const buf = await readFile(`${ROOT}/${url.replace("http://local/", "")}`);
  return new Response(buf, {
    headers: { "content-length": String(buf.length) },
  });
}) as unknown as typeof fetch;

it("speaks with real Supertonic 3 on WASM", async () => {
  ort.env.wasm.numThreads = 1;
  const adapter = new SupertonicAdapter({
    baseUrl: "http://local",
    hasWebGPU: () => false,
    loadRuntime: async () => ort as unknown as OrtRuntime,
    store: new ModelStore({ caches, fetch: diskFetch }),
  });
  const t0 = performance.now();
  const r = await adapter.load({ device: "wasm", onProgress() {} });
  const loadMs = performance.now() - t0;
  expect(r.ok).toBe(true);
  const text =
    "The quick brown fox jumps over the lazy dog. Open source speech runs right here in your browser.";
  const chunks: { s: number; sr: number; ms: number; audio: Float32Array }[] =
    [];
  const t1 = performance.now();
  await adapter.speak(
    {
      text,
      voiceId: "F1",
      settings: { speed: 1, steps: 8, language: "en" },
      signal: new AbortController().signal,
    },
    (c) =>
      chunks.push({
        s: c.audio.length / c.sampleRate,
        sr: c.sampleRate,
        ms: performance.now() - t1,
        audio: c.audio,
      }),
  );
  const total = performance.now() - t1;
  const secs = chunks.reduce((n, c) => n + c.s, 0);
  const all = new Float32Array(chunks.reduce((n, c) => n + c.audio.length, 0));
  let o = 0;
  for (const c of chunks) {
    all.set(c.audio, o);
    o += c.audio.length;
  }
  const check = selfCheck(all, chunks[0]!.sr, { chars: text.length });
  await writeFile(
    "/tmp/claude-0/s/610925668904/scratchpad/supertonic.wav",
    encodeWav(all, chunks[0]!.sr),
  );
  console.log(
    JSON.stringify({
      loadMs,
      firstChunkMs: chunks[0]!.ms,
      totalMs: total,
      audioSec: secs,
      rtf: total / 1000 / secs,
      check: check.ok,
      metrics: check.metrics,
      rssMB: process.memoryUsage().rss / 1e6,
    }),
  );
  for (const steps of [2, 4]) {
    const t = performance.now();
    let sec = 0;
    await adapter.speak(
      {
        text,
        voiceId: "M1",
        settings: { speed: 1, steps, language: "en" },
        signal: new AbortController().signal,
      },
      (c) => (sec += c.audio.length / c.sampleRate),
    );
    console.log(
      JSON.stringify({ steps, rtf: (performance.now() - t) / 1000 / sec }),
    );
  }
  expect(check.ok).toBe(true);
}, 600_000);
