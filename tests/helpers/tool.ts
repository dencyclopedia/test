// Test rig for ToolController: the fake engine over a loopback, a hand-driven AudioContext and
// in-memory storage. Time for playback moves only when the test advances `clock`.
import type { PlayerEvents } from "../../src/core/audio/player";
import {
  StreamingPlayer,
  type AudioContextLike,
} from "../../src/core/audio/player";
import type { KeyValueStore } from "../../src/core/device";
import type { FakeOptions } from "../../src/engines/fake/adapter";
import { fakeModel, type ToolModel } from "../../src/tool/catalog";
import {
  ToolController,
  type ControllerDeps,
  type SavedFile,
} from "../../src/tool/controller";
import { loopback } from "./loopback";

export function memoryKv(): KeyValueStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
}

export function fakeAudioContext() {
  const sources: {
    onended: (() => void) | null;
    stopped: boolean;
    start(when?: number): void;
  }[] = [];
  const ctx = {
    currentTime: 0,
    state: "running",
    destination: {},
    async resume() {},
    async suspend() {
      this.state = "suspended";
    },
    async close() {},
    createBuffer: (_c: number, length: number, rate: number) => ({
      duration: length / rate,
      copyToChannel() {},
    }),
    createBufferSource() {
      const s = {
        buffer: null as unknown,
        onended: null as (() => void) | null,
        stopped: false,
        connect() {},
        start() {},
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
    ctx: ctx as unknown as AudioContextLike & { currentTime: number },
    sources,
  };
}

export interface Rig {
  controller: ToolController;
  kv: ReturnType<typeof memoryKv>;
  saved: SavedFile[];
  audio: ReturnType<typeof fakeAudioContext>;
  model: ToolModel;
  setOnline(v: boolean): void;
  cache: Set<string>;
  /** End playback: let the clock pass the end of the queued audio and fire onended for each source. */
  finishPlayback(): void;
}

export function makeRig(
  opts: {
    fake?: FakeOptions;
    models?: ToolModel[];
    text?: string;
    online?: boolean;
    probe?: { webgpu: boolean };
    now?: () => number;
  } = {},
): Rig {
  const kv = memoryKv();
  const saved: SavedFile[] = [];
  const audio = fakeAudioContext();
  const cache = new Set<string>();
  let online = opts.online ?? true;
  let player: StreamingPlayer | null = null;
  const model = fakeModel(40_000_000);
  const catalog = opts.models ?? [model];
  const deps: ControllerDeps = {
    catalog,
    createClient: () =>
      loopback({ downloadMs: 20, chunkDelayMs: 2, ...opts.fake }),
    createPlayer: (events: PlayerEvents) =>
      (player = new StreamingPlayer(audio.ctx, events)),
    probe: async () => ({
      webgpu: opts.probe?.webgpu ?? true,
      wasm: true,
      mobile: false,
      memoryGB: 8,
      cores: 8,
      crossOriginIsolated: false,
    }),
    kv,
    isCached: async (m) => cache.has(m.id),
    markCached: async (m) => void cache.add(m.id),
    listDownloaded: async () =>
      [...cache].map((id) => ({ modelId: id, name: id, bytes: 1 })),
    removeDownloaded: async (m) => void cache.delete(m.id),
    encodeMp3: async () => new Uint8Array([0xff, 0xfb, 1, 2, 3]),
    save: (f) => void saved.push(f),
    isOnline: () => online,
    now: opts.now ?? (() => Date.now()),
    tickMs: 5,
  };
  const controller = new ToolController(deps, {
    modelId: model.id,
    voiceId: "fake-a",
    text: opts.text ?? "Hello there. This is a short test of the speech tool.",
  });
  return {
    controller,
    kv,
    saved,
    audio,
    model,
    cache,
    setOnline(v) {
      online = v;
      controller.setOnline(v);
    },
    finishPlayback() {
      audio.ctx.currentTime += 1000;
      for (const s of audio.sources) s.onended?.();
      void player;
    },
  };
}

export const until = async (cond: () => boolean, ms = 3000): Promise<void> => {
  const t0 = Date.now();
  while (!cond()) {
    if (Date.now() - t0 > ms) throw new Error("until: timed out");
    await new Promise((r) => setTimeout(r, 3));
  }
};
