import type { WordTiming } from "./timing";

// The engine contract (PLAN.md §5.4). The main thread never touches engine internals: it speaks
// only this interface (inside a worker) and the message protocol below (across the worker boundary).

export type Device = "webgpu" | "wasm";

export interface Capabilities {
  webgpu: boolean;
  wasm: boolean;
}

export type LoadFailReason =
  | "gpu-selfcheck-failed"
  | "download-failed"
  | "out-of-memory"
  | "unsupported"
  | "cancelled";

export type LoadResult =
  | { ok: true; device: Device }
  | { ok: false; reason: LoadFailReason; detail?: string };

export interface LoadOptions {
  device: Device;
  /** Called with monotonically non-decreasing `loaded`; the last call has loaded === total. */
  onProgress(loaded: number, total: number): void;
  signal?: AbortSignal;
}

export interface SpeakRequest {
  text: string;
  voiceId: string;
  settings: Record<string, unknown>;
  signal: AbortSignal;
}

/** One piece of synthesized audio. Each chunk carries its own sample rate. */
export interface AudioChunk {
  /** 0-based, strictly increasing, no gaps. */
  index: number;
  /** Total number of chunks for this request. */
  total: number;
  /** The original text this chunk covers (a slice of the request text, for highlighting). */
  text: string;
  /** Character offsets of `text` within the request text. */
  start: number;
  end: number;
  audio: Float32Array;
  sampleRate: number;
  /** Optional word timings from the engine (offsets into the request text, seconds from the chunk start). */
  words?: WordTiming[];
}

export interface Adapter {
  /** Per-engine input limits used by the shared chunker. */
  readonly limits: { maxChars: number };
  /** Can this engine run here, and on which device? */
  capabilities(): Promise<Capabilities>;
  /** Download weights (with progress), build the session, run the self-check. */
  load(opts: LoadOptions): Promise<LoadResult>;
  /** Stream audio. Must stop within one chunk after `signal` aborts and then resolve (not reject). */
  speak(req: SpeakRequest, onChunk: (c: AudioChunk) => void): Promise<void>;
  /** Engine-specific extras (phonemize, voice blend, ...). */
  extras?: Record<string, (...args: unknown[]) => Promise<unknown>>;
  /** Free everything. After dispose the adapter is unusable. */
  dispose(): void;
}

// ---------------------------------------------------------------------------
// Worker message protocol. Every request has an `id`; replies echo it.
// ---------------------------------------------------------------------------

export type ClientMessage =
  | { id: number; type: "capabilities" }
  | { id: number; type: "load"; device: Device }
  | {
      id: number;
      type: "speak";
      text: string;
      voiceId: string;
      settings: Record<string, unknown>;
    }
  | { id: number; type: "extra"; name: string; args: unknown[] }
  | { id: number; type: "cancel"; target: number }
  | { id: number; type: "dispose" };

export type WorkerMessage =
  | { id: number; type: "result"; value: unknown }
  | { id: number; type: "progress"; loaded: number; total: number }
  | { id: number; type: "chunk"; chunk: AudioChunk }
  | { id: number; type: "done" }
  | { id: number; type: "error"; message: string };

/** The part of a Worker (or a MessagePort in tests) that the client and server need. */
export interface WorkerLike {
  postMessage(message: unknown, transfer?: Transferable[]): void;
  addEventListener(type: "message", listener: (e: MessageEvent) => void): void;
  addEventListener(type: "error", listener: (e: Event) => void): void;
  removeEventListener(
    type: "message",
    listener: (e: MessageEvent) => void,
  ): void;
  terminate?(): void;
}
