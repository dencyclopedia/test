// The tool's brain: one state machine for download, load, generate, play and export, with no
// React in it. The island renders `ToolState`; tests drive the controller directly.
// States: docs/DESIGN.md §7.3.
import type { Device, LoadResult } from "../core/adapter";
import {
  clearGpuFailed,
  hasGpuFailed,
  markGpuFailed,
  pickDevice,
  type DeviceInfo,
  type DevicePreference,
  type KeyValueStore,
} from "../core/device";
import { splitSentences } from "../core/chunker";
import {
  buildTimeline,
  chunkForOffset,
  emptyTimeline,
  type TimedChunk,
  type Timeline,
  type WordTiming,
} from "../core/timing";
import type { EngineClient } from "../core/engine-client";
import { encodeWav, stitch, type PcmChunk } from "../core/audio/wav";
import type {
  PlayerEvents,
  PlayerState,
  StreamingPlayer,
} from "../core/audio/player";
import { createStore, type Store } from "../core/store";
import { TOOL_TEXT_LIMIT } from "../site.config";
import { smallerAlternative, type ToolModel } from "./catalog";
import {
  loadSettings,
  resetSettings,
  saveSettings,
  switchSettings,
  type SettingValues,
} from "./settings";

export type Phase =
  | "idle"
  | "downloading"
  | "preparing"
  | "starting"
  | "playing"
  | "paused"
  | "done"
  | "error";

export type ErrorKind =
  "oom" | "download" | "unsupported" | "offline" | "unknown";

export interface ToolError {
  kind: ErrorKind;
  /** Short code for bug reports. */
  code: string;
  detail?: string;
}

export type Notice =
  | { kind: "gpu-fallback" }
  | { kind: "slow"; suggestion: { modelId: string; name: string } | null }
  | { kind: "setting-dropped"; labels: string[] };

export interface RunStats {
  audioSeconds: number;
  generationSeconds: number;
  device: Device;
}

export interface ToolState {
  modelId: string;
  voiceId: string;
  text: string;
  settings: SettingValues;
  /** Seconds of silence between sentences in exports. */
  pauseMs: number;
  format: "mp3" | "wav";
  devicePreference: DevicePreference;
  /** Model weights are on this device. */
  cached: boolean;
  online: boolean;
  phase: Phase;
  loadedBytes: number;
  totalBytes: number;
  etaSeconds: number | null;
  device: Device | null;
  position: number;
  duration: number;
  chunkIndex: number;
  chunkTotal: number;
  hasAudio: boolean;
  stats: RunStats | null;
  notice: Notice | null;
  error: ToolError | null;
  exporting: boolean;
  recent: string[];
  /** Word and sentence timing of what is playing, for the live highlight. */
  timeline: Timeline;
  /** The text the audio was generated from; the highlight only applies while the text still matches. */
  generatedText: string | null;
}

export interface DownloadedModel {
  modelId: string;
  name: string;
  bytes: number;
}

export interface SavedFile {
  bytes: Uint8Array;
  name: string;
  mime: string;
}

export interface ControllerDeps {
  catalog: ToolModel[];
  createClient(model: ToolModel): EngineClient;
  createPlayer(events: PlayerEvents): StreamingPlayer;
  probe(): Promise<DeviceInfo>;
  kv: KeyValueStore | null;
  isCached(model: ToolModel): Promise<boolean>;
  markCached(model: ToolModel): Promise<void>;
  listDownloaded(): Promise<DownloadedModel[]>;
  removeDownloaded(model: ToolModel): Promise<void>;
  encodeMp3(audio: Float32Array, sampleRate: number): Promise<Uint8Array>;
  save(file: SavedFile): void;
  isOnline(): boolean;
  now(): number;
  textLimit?: number;
  /** Poll interval for the progress readout. */
  tickMs?: number;
}

interface StoredChunk extends PcmChunk {
  index: number;
  start: number;
  end: number;
  text: string;
  words?: readonly WordTiming[] | undefined;
}

const toTimed = (c: StoredChunk): TimedChunk => ({
  index: c.index,
  start: c.start,
  end: c.end,
  text: c.text,
  duration: c.audio.length / c.sampleRate,
  words: c.words,
});

const BUSY: Phase[] = [
  "downloading",
  "preparing",
  "starting",
  "playing",
  "paused",
];
export const isBusy = (p: Phase): boolean => BUSY.includes(p);

/** Start of the sentence that contains `offset` (0 when there is none). */
export function sentenceStart(text: string, offset: number): number {
  let start = 0;
  for (const sen of splitSentences(text)) {
    if (sen.start <= offset) start = sen.start;
    else break;
  }
  return start;
}

export class ToolController {
  readonly store: Store<ToolState>;
  private client: EngineClient | null = null;
  private player: StreamingPlayer | null = null;
  private loadedModelId: string | null = null;
  private chunks: StoredChunk[] = [];
  private complete = false;
  private replaying = false;
  /** Offset in the text where the current audio starts (0 unless speaking from a sentence). */
  private base = 0;
  private abort: AbortController | null = null;
  private ticker: ReturnType<typeof setInterval> | null = null;
  private stats: RunStats | null = null;
  private run = 0; // bumped on every speak/stop so stale async work can tell it is stale
  private readonly limit: number;

  constructor(
    private readonly deps: ControllerDeps,
    initial: { modelId: string; voiceId: string; text?: string },
  ) {
    this.limit = deps.textLimit ?? TOOL_TEXT_LIMIT;
    const model = this.modelById(initial.modelId);
    this.store = createStore<ToolState>({
      modelId: model.id,
      voiceId: initial.voiceId,
      text: (initial.text ?? "").slice(0, this.limit),
      settings: loadSettings(deps.kv, model.id, model.settings),
      pauseMs: 250,
      format: "mp3",
      devicePreference: this.readPreference(),
      cached: false,
      online: deps.isOnline(),
      phase: "idle",
      loadedBytes: 0,
      totalBytes: 0,
      etaSeconds: null,
      device: null,
      position: 0,
      duration: 0,
      chunkIndex: 0,
      chunkTotal: 0,
      hasAudio: false,
      stats: null,
      notice: null,
      error: null,
      exporting: false,
      recent: this.readRecent(),
      timeline: emptyTimeline,
      generatedText: null,
    });
  }

  // ----- helpers -------------------------------------------------------------------------

  get state(): ToolState {
    return this.store.getState();
  }
  get catalog(): ToolModel[] {
    return this.deps.catalog;
  }
  get model(): ToolModel {
    return this.modelById(this.state.modelId);
  }
  private modelById(id: string): ToolModel {
    const m =
      this.deps.catalog.find((x) => x.id === id) ?? this.deps.catalog[0];
    if (!m) throw new Error("The tool has no models");
    return m;
  }
  private set(patch: Partial<ToolState>) {
    this.store.setState(patch);
  }
  private readPreference(): DevicePreference {
    const v = this.deps.kv?.getItem("device-pref");
    return v === "cpu" || v === "gpu" ? v : "auto";
  }
  private readRecent(): string[] {
    try {
      const v = JSON.parse(
        this.deps.kv?.getItem("recent-voices") ?? "[]",
      ) as unknown;
      return Array.isArray(v)
        ? v.filter((x): x is string => typeof x === "string").slice(0, 5)
        : [];
    } catch {
      return [];
    }
  }

  // ----- lifecycle -----------------------------------------------------------------------

  /** Find out whether the current model is already on this device. */
  async init(): Promise<void> {
    this.set({ cached: await this.deps.isCached(this.model) });
  }

  dispose(): void {
    this.run++;
    this.abort?.abort();
    this.stopTicker();
    this.player?.stop();
    this.client?.dispose();
    this.client = null;
    this.player = null;
  }

  setOnline(online: boolean): void {
    this.set({ online });
    if (online && this.state.error?.kind === "offline")
      this.set({ error: null, phase: "idle" });
  }

  // ----- inputs --------------------------------------------------------------------------

  setText(text: string): void {
    this.set({ text: text.slice(0, this.limit) });
  }
  get textLimit(): number {
    return this.limit;
  }

  setSetting(key: string, value: unknown): void {
    const settings = { ...this.state.settings, [key]: value };
    this.set({ settings });
    saveSettings(this.deps.kv, this.state.modelId, settings);
  }
  resetSettings(): void {
    const settings = resetSettings(this.model.settings);
    this.set({ settings });
    saveSettings(this.deps.kv, this.state.modelId, settings);
  }
  setPauseMs(pauseMs: number): void {
    this.set({ pauseMs });
  }
  setFormat(format: "mp3" | "wav"): void {
    this.set({ format });
  }

  setDevicePreference(pref: DevicePreference): void {
    try {
      this.deps.kv?.setItem("device-pref", pref);
    } catch {
      /* ignore */
    }
    if (pref === "gpu")
      clearGpuFailed(this.deps.kv, this.model.id, this.model.revision);
    this.set({ devicePreference: pref });
    this.resetEngine(); // the engine is rebuilt on the next Speak
  }

  /** Select a voice; choosing one of another model switches the model (settings are per model). */
  async selectVoice(modelId: string, voiceId: string): Promise<void> {
    const next = this.modelById(modelId);
    const switching = next.id !== this.state.modelId;
    if (isBusy(this.state.phase)) this.stop();
    if (switching) {
      const from = this.model;
      const fromValues = this.state.settings;
      this.resetEngine();
      const { values, dropped } = switchSettings(
        { settings: from.settings, values: fromValues },
        {
          settings: next.settings,
          saved: loadSettings(this.deps.kv, next.id, next.settings),
        },
      );
      this.set({
        modelId: next.id,
        settings: values,
        cached: await this.deps.isCached(next),
        phase: "idle",
        error: null,
        device: null,
        stats: null,
        notice: dropped.length
          ? { kind: "setting-dropped", labels: dropped }
          : null,
      });
      this.chunks = [];
      this.complete = false;
      this.set({
        hasAudio: false,
        position: 0,
        duration: 0,
        timeline: emptyTimeline,
        generatedText: null,
      });
    }
    const recent = [
      `${next.id}:${voiceId}`,
      ...this.state.recent.filter((r) => r !== `${next.id}:${voiceId}`),
    ].slice(0, 5);
    try {
      this.deps.kv?.setItem("recent-voices", JSON.stringify(recent));
      this.deps.kv?.setItem("voice", `${next.id}:${voiceId}`);
    } catch {
      /* ignore */
    }
    this.set({ voiceId, recent });
  }

  dismissNotice(): void {
    this.set({ notice: null });
  }

  // ----- speak ---------------------------------------------------------------------------

  /** Speak the text, or from the sentence that contains `from` (a character offset). */
  async speak(opts: { from?: number } = {}): Promise<void> {
    const s = this.state;
    if (!s.text.trim()) return;
    if (isBusy(s.phase)) return;
    const run = ++this.run;
    this.player?.stop();
    this.chunks = [];
    this.complete = false;
    this.replaying = false;
    this.base = opts.from ? sentenceStart(s.text, opts.from) : 0;
    this.stats = null;
    this.set({
      timeline: emptyTimeline,
      generatedText: s.text,
      error: null,
      notice: null,
      hasAudio: false,
      stats: null,
      position: 0,
      duration: 0,
      chunkIndex: 0,
      chunkTotal: 0,
    });

    if (this.loadedModelId !== this.model.id) {
      if (!s.cached && !this.deps.isOnline()) {
        this.set({
          phase: "error",
          error: { kind: "offline", code: "E-OFFLINE" },
        });
        return;
      }
      const ok = await this.ensureLoaded(run);
      if (!ok || run !== this.run) return;
    }
    await this.generate(run);
  }

  private resetEngine(): void {
    this.client?.dispose();
    this.client = null;
    this.loadedModelId = null;
    this.set({ device: null });
  }

  private async ensureLoaded(run: number): Promise<boolean> {
    const model = this.model;
    for (let attempt = 0; attempt < 2; attempt++) {
      this.client ??= this.deps.createClient(model);
      const client = this.client;
      let device: Device | null;
      try {
        const [caps, info] = await Promise.all([
          client.capabilities(),
          this.deps.probe(),
        ]);
        device = pickDevice({
          info,
          engine: caps,
          preference: this.state.devicePreference,
          gpuFailed: hasGpuFailed(this.deps.kv, model.id, model.revision),
        });
      } catch (e) {
        return this.fail("unknown", "E-CAPS", e);
      }
      if (run !== this.run) return false;
      if (!device) return this.fail("unsupported", "E-UNSUPPORTED");

      const cached = this.state.cached;
      const t0 = this.deps.now();
      this.abort = new AbortController();
      this.set({
        phase: cached ? "preparing" : "downloading",
        loadedBytes: 0,
        totalBytes: model.bytes,
        etaSeconds: null,
        device,
      });
      let result: LoadResult;
      try {
        result = await client.load({
          device,
          signal: this.abort.signal,
          onProgress: (loaded, total) => {
            if (run !== this.run) return;
            const elapsed = (this.deps.now() - t0) / 1000;
            const rate = elapsed > 0 ? loaded / elapsed : 0;
            this.set({
              loadedBytes: loaded,
              totalBytes: total,
              etaSeconds:
                rate > 0 && loaded < total ? (total - loaded) / rate : null,
              ...(loaded >= total && !cached
                ? { phase: "preparing" as const }
                : {}),
            });
          },
        });
      } catch (e) {
        if (run !== this.run) return false;
        return this.fail("unknown", "E-LOAD", e);
      }
      if (run !== this.run) return false;

      if (result.ok) {
        this.loadedModelId = model.id;
        await this.deps.markCached(model);
        this.set({ cached: true, device: result.device, etaSeconds: null });
        return true;
      }
      switch (result.reason) {
        case "gpu-selfcheck-failed":
          markGpuFailed(this.deps.kv, model.id, model.revision);
          this.resetEngine();
          this.set({ notice: { kind: "gpu-fallback" } });
          continue; // second attempt picks the processor
        case "out-of-memory":
          return this.fail("oom", "E-OOM", result.detail);
        case "download-failed":
          return this.fail("download", "E-DOWNLOAD", result.detail);
        case "unsupported":
          return this.fail("unsupported", "E-UNSUPPORTED", result.detail);
        case "cancelled":
          this.set({ phase: "idle", loadedBytes: 0, etaSeconds: null });
          return false;
      }
    }
    return this.fail("unknown", "E-GPU-LOOP");
  }

  private fail(kind: ErrorKind, code: string, cause?: unknown): false {
    this.stopTicker();
    const detail =
      cause instanceof Error
        ? cause.message
        : typeof cause === "string"
          ? cause
          : undefined;
    this.set({
      phase: "error",
      error: { kind, code, ...(detail ? { detail } : {}) },
      etaSeconds: null,
    });
    return false;
  }

  private async generate(run: number): Promise<void> {
    const client = this.client;
    if (!client) return;
    const s = this.state;
    this.abort = new AbortController();
    const { signal } = this.abort;
    this.set({ phase: "starting" });
    this.player = this.deps.createPlayer({
      onState: (ps) => this.onPlayerState(ps, run),
    });
    this.startTicker();
    const t0 = this.deps.now();
    try {
      await client.speak(
        {
          text: s.text.slice(this.base),
          voiceId: s.voiceId,
          settings: s.settings,
          signal,
        },
        (c) => {
          if (run !== this.run) return;
          const base = this.base;
          this.chunks.push({
            audio: c.audio,
            sampleRate: c.sampleRate,
            index: c.index,
            start: c.start + base,
            end: c.end + base,
            text: c.text,
            words: c.words?.map((w) => ({
              ...w,
              start: w.start + base,
              end: w.end + base,
            })),
          });
          this.player?.enqueue({
            audio: c.audio,
            sampleRate: c.sampleRate,
            index: c.index,
          });
          this.set({
            hasAudio: true,
            chunkIndex: c.index + 1,
            chunkTotal: c.total,
            duration: this.player?.duration ?? 0,
            timeline: buildTimeline(this.chunks.map(toTimed)),
            ...(this.state.phase === "starting"
              ? { phase: "playing" as const }
              : {}),
          });
        },
      );
    } catch (e) {
      if (run !== this.run) return;
      this.player?.stop();
      this.fail("unknown", "E-SPEAK", e);
      return;
    }
    if (run !== this.run || signal.aborted) return;

    const audioSeconds = this.chunks.reduce(
      (n, c) => n + c.audio.length / c.sampleRate,
      0,
    );
    this.stats = {
      audioSeconds,
      generationSeconds: (this.deps.now() - t0) / 1000,
      device: this.state.device ?? "wasm",
    };
    this.complete = true;
    this.player?.finish();
  }

  private onPlayerState(ps: PlayerState, run: number): void {
    if (run !== this.run) return;
    if (ps === "paused") this.set({ phase: "paused" });
    else if (ps === "playing" && this.state.phase === "paused")
      this.set({ phase: "playing" });
    else if (ps === "ended") {
      this.stopTicker();
      const stats = this.stats;
      const slow =
        !this.replaying &&
        stats !== null &&
        stats.audioSeconds >= 2 &&
        stats.generationSeconds > stats.audioSeconds;
      const alt = slow
        ? smallerAlternative(this.deps.catalog, this.model)
        : null;
      this.set({
        phase: "done",
        stats,
        position: this.player?.duration ?? this.state.duration,
        duration: this.player?.duration ?? this.state.duration,
        ...(slow
          ? {
              notice: {
                kind: "slow",
                suggestion: alt ? { modelId: alt.id, name: alt.name } : null,
              } as Notice,
            }
          : {}),
      });
    }
  }

  // ----- transport -----------------------------------------------------------------------

  /** Seconds played, read straight from the player (the state value updates every 100 ms). */
  livePosition(): number {
    return this.player?.position ?? 0;
  }

  /**
   * Replay from the sentence that contains a character offset (click in the text). With all audio
   * generated this restarts the player from that sentence at once; otherwise it generates again from
   * that sentence (the download then covers that run).
   */
  async replayFrom(offset: number): Promise<void> {
    const s = this.state;
    if (s.generatedText !== s.text || !s.text.trim()) return; // the text changed: nothing to replay
    if (
      s.phase === "downloading" ||
      s.phase === "preparing" ||
      s.phase === "starting"
    )
      return;
    const full = buildTimeline(this.chunks.map(toTimed));
    const span = chunkForOffset(full, offset);
    const k = span ? this.chunks.findIndex((c) => c.index === span.index) : -1;
    if (this.complete && this.base === 0 && k >= 0) {
      const run = ++this.run;
      this.abort?.abort();
      this.player?.stop();
      this.stopTicker();
      this.replaying = true;
      const tail = this.chunks.slice(k);
      const player = this.deps.createPlayer({
        onState: (ps) => this.onPlayerState(ps, run),
      });
      this.player = player;
      for (const c of tail)
        player.enqueue({
          audio: c.audio,
          sampleRate: c.sampleRate,
          index: c.index,
        });
      player.finish();
      this.set({
        phase: "playing",
        notice: null,
        position: 0,
        duration: player.duration,
        timeline: buildTimeline(tail.map(toTimed)),
      });
      this.startTicker();
      return;
    }
    if (isBusy(s.phase)) this.stop();
    await this.speak({ from: offset });
  }

  async pause(): Promise<void> {
    await this.player?.pause();
  }
  async resume(): Promise<void> {
    await this.player?.resume();
  }
  async togglePause(): Promise<void> {
    if (this.state.phase === "playing") await this.pause();
    else if (this.state.phase === "paused") await this.resume();
  }

  /** Cancel a download or stop playback and generation. Generated audio stays downloadable. */
  stop(): void {
    this.run++;
    this.abort?.abort();
    this.player?.stop();
    this.stopTicker();
    const had = this.chunks.length > 0;
    this.set({
      phase: "idle",
      loadedBytes: 0,
      etaSeconds: null,
      position: 0,
      hasAudio: had,
    });
  }

  clearError(): void {
    this.set({ error: null, phase: "idle" });
  }

  private startTicker(): void {
    this.stopTicker();
    this.ticker = setInterval(() => {
      if (!this.player) return;
      this.set({
        position: this.player.position,
        duration: this.player.duration,
      });
    }, this.deps.tickMs ?? 100);
  }
  private stopTicker(): void {
    if (this.ticker) clearInterval(this.ticker);
    this.ticker = null;
  }

  // ----- export --------------------------------------------------------------------------

  /** Encode what has been generated and hand it to `save`. */
  async download(format: "mp3" | "wav" = this.state.format): Promise<void> {
    if (this.chunks.length === 0 || this.state.exporting) return;
    this.set({ exporting: true });
    try {
      const joined = stitch(this.chunks, { gapMs: this.state.pauseMs });
      const base = `${this.state.modelId}-${this.state.voiceId}`;
      const bytes =
        format === "mp3"
          ? await this.deps.encodeMp3(joined.audio, joined.sampleRate)
          : encodeWav(joined.audio, joined.sampleRate);
      this.deps.save({
        bytes,
        name: `${base}.${format}`,
        mime: format === "mp3" ? "audio/mpeg" : "audio/wav",
      });
    } catch (e) {
      this.set({
        error: {
          kind: "unknown",
          code: "E-EXPORT",
          detail: e instanceof Error ? e.message : String(e),
        },
      });
    } finally {
      this.set({ exporting: false });
    }
  }

  // ----- downloaded models -----------------------------------------------------------------

  listDownloaded(): Promise<DownloadedModel[]> {
    return this.deps.listDownloaded();
  }

  async removeDownloaded(modelId: string): Promise<void> {
    const model = this.modelById(modelId);
    if (model.id === this.state.modelId) {
      if (isBusy(this.state.phase)) this.stop();
      this.resetEngine();
    }
    await this.deps.removeDownloaded(model);
    if (model.id === this.state.modelId) {
      this.set({ cached: false });
      if (this.state.error?.kind === "oom")
        this.set({ error: null, phase: "idle" });
    }
  }
}
