// Real browser dependencies for the controller (storage, audio, files). Everything here is
// guarded so that importing it on the server does not touch browser globals.
import { createSupertonicClient } from "../engines/supertonic";
import {
  StreamingPlayer,
  type AudioContextLike,
  type PlayerEvents,
} from "../core/audio/player";
import { startAnalyserLoop, type AnalyserLike } from "../core/audio/analyser";
import { probeDevice, type KeyValueStore } from "../core/device";
import type { EngineClient } from "../core/engine-client";
import { ModelStore } from "../core/storage";
import { createFakeClient } from "../engines/fake";
import type { FakeOptions } from "../engines/fake/adapter";
import type { ToolModel } from "./catalog";
import {
  ToolController,
  type ControllerDeps,
  type DownloadedModel,
} from "./controller";

export function browserKv(): KeyValueStore | null {
  try {
    const ls = globalThis.localStorage;
    ls.getItem("probe");
    return ls;
  } catch {
    return null; // blocked (private mode, cookies off): settings last for this visit only
  }
}

/** Engines by model id. Real engines register here as their steps land (docs/BUILD.md step 10). */
const ENGINE_FACTORIES: Record<string, () => EngineClient> = {
  "supertonic-3": () => createSupertonicClient(),
};

export function engineFor(model: ToolModel, fake: FakeOptions): EngineClient {
  if (model.fake) return createFakeClient({ ...fake, modelBytes: model.bytes });
  const make = ENGINE_FACTORIES[model.id];
  if (!make) throw new Error(`No engine is available for ${model.name}`);
  return make();
}

export interface BrowserOptions {
  catalog: ToolModel[];
  fake?: FakeOptions;
  textLimit?: number;
}

export function browserDeps({
  catalog,
  fake = {},
  textLimit,
}: BrowserOptions): ControllerDeps {
  const kv = browserKv();
  const store = new ModelStore();
  let ctx: AudioContextLike | null = null;

  const isCached = async (m: ToolModel): Promise<boolean> => {
    if (m.fake) return kv?.getItem(`cached:${m.id}`) === "1";
    if (m.weightUrls.length === 0) return false;
    const has = await Promise.all(m.weightUrls.map((u) => store.has(u)));
    return has.every(Boolean);
  };

  return {
    catalog,
    ...(textLimit ? { textLimit } : {}),
    kv,
    createClient: (m) => engineFor(m, fake),
    createPlayer: (events: PlayerEvents) => {
      ctx ??= new AudioContext() as unknown as AudioContextLike;
      let stopLoop: (() => void) | null = null;
      const end = () => {
        stopLoop?.();
        stopLoop = null;
      };
      const player = new StreamingPlayer(ctx, {
        ...events,
        // The visuals read the analyser only while sound plays (docs/DESIGN.md §5.1).
        onState: (st) => {
          if (st === "playing" && !stopLoop)
            stopLoop = startAnalyserLoop(analyser);
          else if (st === "idle" || st === "ended") end();
          events.onState?.(st);
        },
      });
      const analyser = player.analyser as AnalyserLike;
      analyser.fftSize = 512;
      return player;
    },
    // The fake engine can simulate the browser's WebGPU support (tests and the dev page).
    probe: async () => {
      const info = await probeDevice();
      return fake.webgpu === undefined
        ? info
        : { ...info, webgpu: fake.webgpu };
    },
    isCached,
    markCached: async (m) => {
      if (m.fake) kv?.setItem(`cached:${m.id}`, "1"); // real models are cached by ModelStore itself
    },
    listDownloaded: async (): Promise<DownloadedModel[]> => {
      const out: DownloadedModel[] = [];
      for (const m of catalog)
        if (await isCached(m))
          out.push({ modelId: m.id, name: m.name, bytes: m.bytes });
      return out;
    },
    removeDownloaded: async (m) => {
      if (m.fake) kv?.removeItem(`cached:${m.id}`);
      else for (const u of m.weightUrls) await store.remove(u);
    },
    encodeMp3: async (audio, rate) =>
      (await import("../core/audio/mp3")).encodeMp3(audio, rate),
    save: ({ bytes, name, mime }) => {
      const url = URL.createObjectURL(
        new Blob([bytes as BlobPart], { type: mime }),
      );
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    },
    isOnline: () =>
      typeof navigator === "undefined" ? true : navigator.onLine,
    now: () => performance.now(),
  };
}

export interface UrlParams {
  /** "<modelId>:<voiceId>" */
  voice: string | null;
  text: string | null;
  fake: FakeOptions;
}

/** ?voice=model:voice&text=...; the text never leaves the page. ?fake={...} configures the fake engine. */
export function readUrlParams(search: string, allowFake: boolean): UrlParams {
  const p = new URLSearchParams(search);
  let fake: FakeOptions = {};
  const raw = p.get("fake");
  if (allowFake && raw) {
    try {
      fake = JSON.parse(raw) as FakeOptions;
    } catch {
      /* ignore bad JSON */
    }
  }
  return { voice: p.get("voice"), text: p.get("text"), fake };
}

export function pickInitial(
  catalog: ToolModel[],
  voiceParam: string | null,
  kv: KeyValueStore | null,
) {
  const want = voiceParam ?? kv?.getItem("voice") ?? null;
  const [mid, vid] = want?.split(":") ?? [];
  const model = catalog.find((m) => m.id === mid) ?? catalog[0];
  if (!model) throw new Error("The tool has no models");
  const voice = model.voices.find((v) => v.id === vid) ?? model.voices[0];
  if (!voice) throw new Error(`${model.name} has no voices`);
  return { modelId: model.id, voiceId: voice.id };
}

export function createBrowserController(
  opts: BrowserOptions & { voice?: string | null; text?: string | null },
): ToolController {
  const deps = browserDeps(opts);
  const init = pickInitial(opts.catalog, opts.voice ?? null, deps.kv);
  return new ToolController(deps, { ...init, text: opts.text ?? "" });
}
