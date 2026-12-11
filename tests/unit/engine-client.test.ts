import { describe, expect, it, vi } from "vitest";
import type { ClientMessage, WorkerLike } from "../../src/core/adapter";
import { EngineClient } from "../../src/core/engine-client";
import { loopback } from "../helpers/loopback";

/** A worker that records what the client sends and lets the test answer by hand. */
function manualWorker() {
  const listeners = {
    message: new Set<(e: MessageEvent) => void>(),
    error: new Set<(e: Event) => void>(),
  };
  const sent: ClientMessage[] = [];
  const worker: WorkerLike & { terminated: boolean } = {
    terminated: false,
    postMessage: (m) => void sent.push(m as ClientMessage),
    addEventListener: ((t: "message" | "error", l: never) =>
      void listeners[t].add(l)) as WorkerLike["addEventListener"],
    removeEventListener: (_t, l) => void listeners.message.delete(l),
    terminate() {
      this.terminated = true;
    },
  };
  return {
    worker,
    sent,
    reply: (data: unknown) =>
      listeners.message.forEach((l) => l({ data } as MessageEvent)),
    crash: (message: string) =>
      listeners.error.forEach((l) => l({ message } as unknown as Event)),
  };
}

describe("EngineClient", () => {
  it("tags every request with a unique id and routes replies by id", async () => {
    const w = manualWorker();
    const c = new EngineClient(w.worker);
    const a = c.capabilities();
    const b = c.capabilities();
    expect(w.sent.map((m) => m.id)).toEqual([1, 2]);
    w.reply({ id: 2, type: "result", value: { webgpu: false, wasm: true } });
    w.reply({ id: 1, type: "result", value: { webgpu: true, wasm: true } });
    expect(await a).toEqual({ webgpu: true, wasm: true });
    expect(await b).toEqual({ webgpu: false, wasm: true });
  });

  it("forwards progress and chunks, then resolves on done", async () => {
    const w = manualWorker();
    const c = new EngineClient(w.worker);
    const progress: number[] = [];
    const chunks: number[] = [];
    const load = c.load({
      device: "wasm",
      onProgress: (l) => progress.push(l),
    });
    w.reply({ id: 1, type: "progress", loaded: 5, total: 10 });
    w.reply({ id: 1, type: "progress", loaded: 10, total: 10 });
    w.reply({ id: 1, type: "result", value: { ok: true, device: "wasm" } });
    expect(await load).toEqual({ ok: true, device: "wasm" });
    expect(progress).toEqual([5, 10]);

    const speak = c.speak({ text: "hi", voiceId: "v", settings: {} }, (ch) =>
      chunks.push(ch.index),
    );
    w.reply({
      id: 2,
      type: "chunk",
      chunk: {
        index: 0,
        total: 1,
        text: "hi",
        start: 0,
        end: 2,
        audio: new Float32Array(1),
        sampleRate: 24000,
      },
    });
    w.reply({ id: 2, type: "done" });
    await speak;
    expect(chunks).toEqual([0]);
  });

  it("sends a cancel message for the right target when the signal aborts", () => {
    const w = manualWorker();
    const c = new EngineClient(w.worker);
    const ac = new AbortController();
    void c.speak(
      { text: "hi", voiceId: "v", settings: {}, signal: ac.signal },
      () => {},
    );
    ac.abort();
    expect(w.sent[1]).toMatchObject({ type: "cancel", target: 1 });
  });

  it("rejects with the worker's error message", async () => {
    const w = manualWorker();
    const c = new EngineClient(w.worker);
    const p = c.speak({ text: "x", voiceId: "v", settings: {} }, () => {});
    w.reply({ id: 1, type: "error", message: "boom" });
    await expect(p).rejects.toThrow("boom");
  });

  it("rejects pending calls when the worker crashes", async () => {
    const w = manualWorker();
    const c = new EngineClient(w.worker);
    const p = c.capabilities();
    w.crash("worker died");
    await expect(p).rejects.toThrow("worker died");
  });

  it("dispose terminates the worker, rejects pending calls and blocks new ones", async () => {
    const w = manualWorker();
    const c = new EngineClient(w.worker);
    const p = c.capabilities();
    c.dispose();
    await expect(p).rejects.toThrow(/disposed/);
    expect(w.worker.terminated).toBe(true);
    expect(w.sent.some((m) => m.type === "dispose")).toBe(true);
    await expect(c.capabilities()).rejects.toThrow(/disposed/);
    expect(() => c.dispose()).not.toThrow();
  });

  it("ignores replies for unknown ids", () => {
    const w = manualWorker();
    new EngineClient(w.worker);
    expect(() => w.reply({ id: 99, type: "done" })).not.toThrow();
  });
});

describe("EngineClient over the loopback worker", () => {
  it("switching model = dispose the old client: its speak stops and new calls fail", async () => {
    const c = loopback({ downloadMs: 10, chunkDelayMs: 5 });
    await c.load({ device: "wasm", onProgress: () => {} });
    const chunks: number[] = [];
    const text =
      Array.from(
        { length: 8 },
        (_, i) =>
          `Sentence number ${i}, which is long enough to be its own chunk of text`,
      ).join(". ") + ".";
    const speaking = c.speak(
      { text, voiceId: "fake-a", settings: {} },
      (ch) => {
        chunks.push(ch.index);
        if (ch.index === 0) c.dispose();
      },
    );
    await expect(speaking).rejects.toThrow(/disposed/);
    expect(chunks.length).toBeLessThan(8);
    await expect(c.capabilities()).rejects.toThrow();
  });

  it("an engine error surfaces as a rejection and the client stays usable", async () => {
    const c = loopback({ downloadMs: 10, chunkDelayMs: 1, failSpeakAfter: 1 });
    await c.load({ device: "wasm", onProgress: () => {} });
    const text =
      "One sentence that is quite long indeed. Another sentence that is also quite long indeed. And a third one for good measure here.";
    await expect(
      c.speak({ text, voiceId: "fake-a", settings: {} }, () => {}),
    ).rejects.toThrow(/Simulated synthesis failure/);
    expect(await c.capabilities()).toMatchObject({ wasm: true });
    c.dispose();
  });

  it("reports a failed load as data, not an exception", async () => {
    const c = loopback({ downloadMs: 10, failLoad: "out-of-memory" });
    expect(await c.load({ device: "wasm", onProgress: vi.fn() })).toMatchObject(
      { ok: false, reason: "out-of-memory" },
    );
    c.dispose();
  });

  it("cancelling a load returns reason 'cancelled'", async () => {
    const c = loopback({ downloadMs: 1000 });
    const ac = new AbortController();
    const p = c.load({
      device: "wasm",
      onProgress: () => ac.abort(),
      signal: ac.signal,
    });
    expect(await p).toMatchObject({ ok: false, reason: "cancelled" });
    c.dispose();
  });
});
