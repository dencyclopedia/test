// The shared adapter contract (PLAN.md §9.2). Every adapter must pass it: load, progress
// monotonic, ordered chunks, cancel within one chunk, dispose. Call runAdapterContract() from a
// test file with a factory for a fresh adapter.
import { describe, expect, it } from "vitest";
import type {
  Adapter,
  AudioChunk,
  Capabilities,
  LoadOptions,
  LoadResult,
  SpeakRequest,
} from "../../src/core/adapter";
import { selfCheck } from "../../src/core/selfcheck";

/** What the contract needs: the Adapter interface without `limits` (a client has none). */
export interface ContractAdapter {
  capabilities(): Promise<Capabilities>;
  load(
    opts: Omit<LoadOptions, "signal"> & { signal?: AbortSignal },
  ): Promise<LoadResult>;
  speak(
    req: Omit<SpeakRequest, "signal"> & { signal?: AbortSignal },
    onChunk: (c: AudioChunk) => void,
  ): Promise<void>;
  dispose(): void;
}

/** Wrap a real Adapter (which requires a signal) so the contract can call it without one. */
export function fromAdapter(a: Adapter): ContractAdapter {
  return {
    capabilities: () => a.capabilities(),
    load: (o) => a.load(o),
    speak: (r, onChunk) =>
      a.speak(
        { ...r, signal: r.signal ?? new AbortController().signal },
        onChunk,
      ),
    dispose: () => a.dispose(),
  };
}

export interface ContractConfig {
  /** A fresh adapter for every test. */
  make: () => ContractAdapter;
  /** A fresh adapter that reports WebGPU as unavailable (to test the unsupported path), if possible. */
  makeWithoutWebgpu?: () => ContractAdapter;
  voiceId: string;
  /** Text long enough to produce several chunks. */
  longText: string;
}

const SHORT = "Hello there. This is a short test sentence for the engine.";

async function loaded(make: () => ContractAdapter): Promise<ContractAdapter> {
  const a = make();
  const caps = await a.capabilities();
  const device = caps.webgpu ? "webgpu" : "wasm";
  const r = await a.load({ device, onProgress: () => {} });
  expect(r.ok).toBe(true);
  return a;
}

async function collect(
  a: ContractAdapter,
  text: string,
  voiceId: string,
  signal?: AbortSignal,
) {
  const chunks: AudioChunk[] = [];
  await a.speak(
    { text, voiceId, settings: {}, ...(signal ? { signal } : {}) },
    (c) => chunks.push(c),
  );
  return chunks;
}

export function runAdapterContract(name: string, cfg: ContractConfig): void {
  describe(`adapter contract: ${name}`, () => {
    it("reports capabilities with at least one usable backend", async () => {
      const caps = await cfg.make().capabilities();
      expect(typeof caps.webgpu).toBe("boolean");
      expect(typeof caps.wasm).toBe("boolean");
      expect(caps.webgpu || caps.wasm).toBe(true);
    });

    it("loads with monotonic progress that ends complete", async () => {
      const a = cfg.make();
      const caps = await a.capabilities();
      const device = caps.webgpu ? "webgpu" : "wasm";
      const calls: [number, number][] = [];
      const r = await a.load({
        device,
        onProgress: (l, t) => calls.push([l, t]),
      });
      expect(r).toEqual({ ok: true, device });
      expect(calls.length).toBeGreaterThan(0);
      for (const [l, t] of calls) {
        expect(Number.isFinite(l) && Number.isFinite(t)).toBe(true);
        expect(l).toBeGreaterThanOrEqual(0);
        expect(l).toBeLessThanOrEqual(t);
      }
      for (let i = 1; i < calls.length; i++)
        expect(calls[i]![0]).toBeGreaterThanOrEqual(calls[i - 1]![0]);
      const last = calls[calls.length - 1]!;
      expect(last[0]).toBe(last[1]);
      a.dispose();
    });

    it("refuses a device it does not support with reason 'unsupported'", async () => {
      if (!cfg.makeWithoutWebgpu) return;
      const a = cfg.makeWithoutWebgpu();
      const r = await a.load({ device: "webgpu", onProgress: () => {} });
      expect(r).toMatchObject({ ok: false, reason: "unsupported" });
      a.dispose();
    });

    it("streams ordered chunks that cover the text, each with its own sample rate", async () => {
      const a = await loaded(cfg.make);
      const chunks = await collect(a, cfg.longText, cfg.voiceId);
      expect(chunks.length).toBeGreaterThan(1);
      chunks.forEach((c, i) => {
        expect(c.index).toBe(i);
        expect(c.total).toBe(chunks.length);
        expect(Number.isInteger(c.sampleRate) && c.sampleRate >= 8000).toBe(
          true,
        );
        expect(c.audio).toBeInstanceOf(Float32Array);
        expect(c.audio.length).toBeGreaterThan(0);
        expect(cfg.longText.slice(c.start, c.end)).toBe(c.text);
        if (i > 0) expect(c.start).toBeGreaterThanOrEqual(chunks[i - 1]!.end);
      });
      a.dispose();
    });

    it("produces audio that passes the generic self-check", async () => {
      const a = await loaded(cfg.make);
      for (const c of await collect(a, SHORT, cfg.voiceId)) {
        const r = selfCheck(c.audio, c.sampleRate, { chars: c.text.length });
        expect(r.reasons, `chunk ${c.index}`).toEqual([]);
      }
      a.dispose();
    });

    it("stops within one chunk after cancel and then resolves", async () => {
      const a = await loaded(cfg.make);
      const ac = new AbortController();
      const chunks: AudioChunk[] = [];
      let abortedAt = -1;
      await a.speak(
        {
          text: cfg.longText,
          voiceId: cfg.voiceId,
          settings: {},
          signal: ac.signal,
        },
        (c) => {
          chunks.push(c);
          if (c.index === 0) {
            abortedAt = chunks.length;
            ac.abort();
          }
        },
      );
      expect(abortedAt).toBe(1);
      expect(chunks.length).toBeLessThanOrEqual(2); // at most the chunk already in flight
      expect(chunks.length).toBeLessThan(chunks[0]!.total);
      a.dispose();
    });

    it("yields nothing when the signal is already aborted", async () => {
      const a = await loaded(cfg.make);
      const ac = new AbortController();
      ac.abort();
      expect(
        await collect(a, cfg.longText, cfg.voiceId, ac.signal),
      ).toHaveLength(0);
      a.dispose();
    });

    it("yields no chunks for empty text", async () => {
      const a = await loaded(cfg.make);
      expect(await collect(a, "   ", cfg.voiceId)).toHaveLength(0);
      a.dispose();
    });

    it("rejects speak after dispose, and dispose twice is harmless", async () => {
      const a = await loaded(cfg.make);
      a.dispose();
      await expect(collect(a, SHORT, cfg.voiceId)).rejects.toThrow();
      expect(() => a.dispose()).not.toThrow();
    });
  });
}
