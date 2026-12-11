// Main-thread wrapper around one engine worker: request ids, progress, chunks, cancellation and
// termination. One client per engine; terminate it when the visitor switches model.
import type {
  AudioChunk,
  Capabilities,
  ClientMessage,
  Device,
  LoadResult,
  SpeakRequest,
  WorkerLike,
  WorkerMessage,
} from "./adapter";

export interface ClientLoadOptions {
  device: Device;
  onProgress(loaded: number, total: number): void;
  signal?: AbortSignal;
}
export type ClientSpeakRequest = Omit<SpeakRequest, "signal"> & {
  signal?: AbortSignal;
};

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown
  ? Omit<T, K>
  : never;

interface Pending {
  resolve: (v: unknown) => void;
  reject: (e: Error) => void;
  onProgress?: (loaded: number, total: number) => void;
  onChunk?: (c: AudioChunk) => void;
}

export class EngineClient {
  private nextId = 1;
  private readonly pending = new Map<number, Pending>();
  private disposed = false;

  constructor(private readonly worker: WorkerLike) {
    worker.addEventListener("message", this.onMessage);
    worker.addEventListener("error", this.onError);
  }

  private onMessage = (e: MessageEvent) => {
    const m = e.data as WorkerMessage;
    const p = this.pending.get(m.id);
    if (!p) return;
    switch (m.type) {
      case "progress":
        p.onProgress?.(m.loaded, m.total);
        break;
      case "chunk":
        p.onChunk?.(m.chunk);
        break;
      case "result":
        this.pending.delete(m.id);
        p.resolve(m.value);
        break;
      case "done":
        this.pending.delete(m.id);
        p.resolve(undefined);
        break;
      case "error":
        this.pending.delete(m.id);
        p.reject(new Error(m.message));
        break;
    }
  };

  private onError = (e: Event | ErrorEvent) => {
    const message = (e as ErrorEvent).message || "The engine worker crashed";
    this.failAll(new Error(message));
  };

  private failAll(err: Error) {
    for (const [id, p] of this.pending) {
      this.pending.delete(id);
      p.reject(err);
    }
  }

  private send<T>(
    msg: DistributiveOmit<ClientMessage, "id">,
    handlers: Partial<Pending> = {},
    signal?: AbortSignal,
  ): Promise<T> {
    if (this.disposed)
      return Promise.reject(new Error("Engine client is disposed"));
    const id = this.nextId++;
    return new Promise<T>((resolve, reject) => {
      this.pending.set(id, {
        resolve: resolve as (v: unknown) => void,
        reject,
        ...handlers,
      });
      this.worker.postMessage({ ...msg, id } as ClientMessage);
      if (signal) {
        const cancel = () =>
          this.worker.postMessage({
            id: this.nextId++,
            type: "cancel",
            target: id,
          } satisfies ClientMessage);
        if (signal.aborted) cancel();
        else signal.addEventListener("abort", cancel, { once: true });
      }
    });
  }

  capabilities(): Promise<Capabilities> {
    return this.send({ type: "capabilities" });
  }

  load(opts: ClientLoadOptions): Promise<LoadResult> {
    return this.send(
      { type: "load", device: opts.device },
      { onProgress: opts.onProgress },
      opts.signal,
    );
  }

  /** Resolves when the worker reports done. After an abort the engine stops within one chunk. */
  speak(
    req: ClientSpeakRequest,
    onChunk: (c: AudioChunk) => void,
  ): Promise<void> {
    return this.send(
      {
        type: "speak",
        text: req.text,
        voiceId: req.voiceId,
        settings: req.settings,
      },
      { onChunk },
      req.signal,
    );
  }

  extra(name: string, ...args: unknown[]): Promise<unknown> {
    return this.send({ type: "extra", name, args });
  }

  /** Tell the engine to free memory, then terminate the worker. Pending calls are rejected. */
  dispose(): void {
    if (this.disposed) return;
    try {
      this.worker.postMessage({
        id: this.nextId++,
        type: "dispose",
      } satisfies ClientMessage);
    } catch {
      /* worker already gone */
    }
    this.disposed = true;
    this.worker.removeEventListener("message", this.onMessage);
    this.worker.terminate?.();
    this.failAll(new Error("Engine client is disposed"));
  }
}

/** Create a client from a worker factory, e.g. () => new Worker(new URL("./x.worker.ts", import.meta.url), { type: "module" }). */
export function createEngineClient(factory: () => WorkerLike): EngineClient {
  return new EngineClient(factory());
}
