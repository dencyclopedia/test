import { describe, expect, it, vi } from "vitest";
import {
  computeBands,
  computeLevel,
  sampleAnalyser,
  startAnalyserLoop,
} from "../../src/core/audio/analyser";
import {
  StreamingPlayer,
  type AudioContextLike,
  type PlayerState,
  type SourceLike,
} from "../../src/core/audio/player";
import { analyserLevels } from "../../src/core/store";

/** A hand-driven AudioContext: time only moves when the test says so. */
function fakeContext() {
  const sources: (SourceLike & {
    startedAt?: number | undefined;
    stopped: boolean;
  })[] = [];
  const ctx = {
    currentTime: 0,
    state: "running",
    destination: {},
    async resume() {
      this.state = "running";
    },
    async suspend() {
      this.state = "suspended";
    },
    async close() {
      this.state = "closed";
    },
    createBuffer: (_c: number, length: number, rate: number) => ({
      duration: length / rate,
      copyToChannel() {},
    }),
    createBufferSource() {
      const s = {
        buffer: null as unknown,
        onended: null as (() => void) | null,
        stopped: false,
        startedAt: undefined as number | undefined,
        connect() {},
        start(w?: number) {
          s.startedAt = w;
        },
        stop() {
          s.stopped = true;
        },
      };
      sources.push(s);
      return s;
    },
    createAnalyser: () => ({ connect() {} }),
  };
  return {
    ctx: ctx as unknown as AudioContextLike & {
      currentTime: number;
      state: string;
    },
    sources,
  };
}
const chunk = (sec: number, index?: number) => ({
  audio: new Float32Array(Math.round(sec * 24000)),
  sampleRate: 24000,
  ...(index !== undefined ? { index } : {}),
});

describe("StreamingPlayer", () => {
  it("schedules chunks back to back and starts playing on the first", () => {
    const { ctx, sources } = fakeContext();
    const states: PlayerState[] = [];
    const p = new StreamingPlayer(ctx, { onState: (s) => states.push(s) });
    p.enqueue(chunk(1, 0));
    p.enqueue(chunk(0.5, 1));
    p.enqueue(chunk(2, 2));
    expect(states).toEqual(["playing"]);
    expect(sources.map((s) => s.startedAt)).toEqual([0.02, 1.02, 1.52]);
    expect(p.duration).toBeCloseTo(3.5, 5);
  });

  it("tracks the position and the chunk at that position", () => {
    const { ctx } = fakeContext();
    const p = new StreamingPlayer(ctx);
    p.enqueue(chunk(1, 0));
    p.enqueue(chunk(1, 1));
    ctx.currentTime = 0.52; // 0.5 s into the first chunk
    expect(p.position).toBeCloseTo(0.5, 5);
    expect(p.indexAt()).toBe(0);
    ctx.currentTime = 1.52;
    expect(p.indexAt()).toBe(1);
    ctx.currentTime = 99;
    expect(p.position).toBeCloseTo(2, 5); // clamped to what was queued
  });

  it("pauses with suspend(), resumes, and reports the state", async () => {
    const { ctx } = fakeContext();
    const states: PlayerState[] = [];
    const p = new StreamingPlayer(ctx, { onState: (s) => states.push(s) });
    p.enqueue(chunk(1));
    await p.pause();
    expect(ctx.state).toBe("suspended");
    expect(p.state).toBe("paused");
    await p.resume();
    expect(p.state).toBe("playing");
    expect(states).toEqual(["playing", "paused", "playing"]);
  });

  it("schedules a late chunk as soon as possible after an underrun", () => {
    const { ctx, sources } = fakeContext();
    const p = new StreamingPlayer(ctx);
    p.enqueue(chunk(0.5));
    ctx.currentTime = 3;
    p.enqueue(chunk(0.5));
    expect(sources[1]!.startedAt).toBe(3);
  });

  it("ends after finish() once the last chunk's source ends", () => {
    const { ctx, sources } = fakeContext();
    const states: PlayerState[] = [];
    const p = new StreamingPlayer(ctx, { onState: (s) => states.push(s) });
    p.enqueue(chunk(0.5));
    p.enqueue(chunk(0.5));
    p.finish();
    sources[0]!.onended?.();
    expect(p.state).toBe("playing");
    sources[1]!.onended?.();
    expect(p.state).toBe("ended");
    expect(states).toEqual(["playing", "ended"]);
  });

  it("ends right away when finish() comes after the last chunk already played out", () => {
    const { ctx, sources } = fakeContext();
    const p = new StreamingPlayer(ctx);
    p.enqueue(chunk(0.5));
    ctx.currentTime = 2;
    sources[0]!.onended?.(); // ended before finish(): nothing else will fire
    p.finish();
    expect(p.state).toBe("ended");
  });

  it("is already ended when finished with nothing queued", () => {
    const { ctx } = fakeContext();
    const p = new StreamingPlayer(ctx);
    p.finish();
    expect(p.state).toBe("ended");
  });

  it("stop() halts every source, clears the queue and returns to idle", () => {
    const { ctx, sources } = fakeContext();
    const p = new StreamingPlayer(ctx);
    p.enqueue(chunk(1));
    p.enqueue(chunk(1));
    p.stop();
    expect(sources.every((s) => s.stopped)).toBe(true);
    expect(p.state).toBe("idle");
    expect(p.duration).toBe(0);
    expect(p.position).toBe(0);
  });

  it("reports chunk starts at their scheduled time", () => {
    vi.useFakeTimers();
    const { ctx } = fakeContext();
    const started: (number | undefined)[] = [];
    const p = new StreamingPlayer(ctx, {
      onChunkStart: (i) => started.push(i),
    });
    p.enqueue(chunk(1, 0));
    p.enqueue(chunk(1, 1));
    vi.advanceTimersByTime(30);
    expect(started).toEqual([0]);
    vi.advanceTimersByTime(1000);
    expect(started).toEqual([0, 1]);
    vi.useRealTimers();
  });
});

describe("analyser helpers", () => {
  it("computes a level from time-domain bytes (128 is silence)", () => {
    expect(computeLevel(new Uint8Array(100).fill(128))).toBe(0);
    expect(
      computeLevel(
        Uint8Array.from({ length: 100 }, (_, i) => (i % 2 ? 255 : 1)),
      ),
    ).toBeGreaterThan(0.9);
    expect(computeLevel([])).toBe(0);
  });

  it("averages the spectrum into bands in 0..1", () => {
    const flat = computeBands(new Uint8Array(256).fill(255), 8);
    expect(flat).toHaveLength(8);
    expect(Array.from(flat).every((v) => Math.abs(v - 1) < 1e-6)).toBe(true);
    expect(
      Array.from(computeBands(new Uint8Array(256), 8)).every((v) => v === 0),
    ).toBe(true);
  });

  it("writes into the shared levels object and the loop stops cleanly", () => {
    const node = {
      fftSize: 64,
      frequencyBinCount: 32,
      getByteFrequencyData: (a: Uint8Array) => a.fill(128),
      getByteTimeDomainData: (a: Uint8Array) =>
        a.forEach((_, i) => (a[i] = i % 2 ? 200 : 56)),
    };
    sampleAnalyser(node);
    expect(analyserLevels.level).toBeGreaterThan(0.4);
    expect(analyserLevels.bands[0]).toBeGreaterThan(0);

    let frames = 0;
    let pending: (() => void) | null = null;
    const stop = startAnalyserLoop(
      node,
      (cb) => ((pending = cb), ++frames),
      () => (pending = null),
    );
    pending!();
    expect(frames).toBe(2);
    stop();
    expect(analyserLevels.level).toBe(0);
    expect(pending).toBeNull();
  });
});
