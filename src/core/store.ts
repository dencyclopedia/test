// A tiny framework-free state store (no dependency). React reads it with useStore() from
// store-react.ts. High-frequency audio levels live outside the store (see `analyserLevels`) so
// the visuals can read them every frame without re-rendering anything.

export type Listener = () => void;

export interface Store<T> {
  getState(): T;
  setState(update: Partial<T> | ((s: T) => Partial<T>)): void;
  subscribe(listener: Listener): () => void;
  reset(): void;
}

export function createStore<T extends object>(initial: T): Store<T> {
  let state = initial;
  const listeners = new Set<Listener>();
  return {
    getState: () => state,
    setState(update) {
      const patch = typeof update === "function" ? update(state) : update;
      const next = { ...state, ...patch };
      if (
        Object.keys(patch).every((k) =>
          Object.is(state[k as keyof T], next[k as keyof T]),
        )
      )
        return;
      state = next;
      listeners.forEach((l) => l());
    },
    subscribe(l) {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    reset() {
      state = initial;
      listeners.forEach((l) => l());
    },
  };
}

export type EngineStatus =
  "idle" | "checking" | "downloading" | "loading" | "ready" | "error";
export type AudioStatus =
  "idle" | "generating" | "playing" | "paused" | "done" | "error";

export interface AppState {
  engine: {
    status: EngineStatus;
    modelId: string | null;
    device: "webgpu" | "wasm" | null;
    loadedBytes: number;
    totalBytes: number;
    error: string | null;
  };
  audio: {
    status: AudioStatus;
    chunkIndex: number;
    chunkTotal: number;
    /** Seconds of audio played / available so far. */
    position: number;
    duration: number;
    error: string | null;
  };
}

export const initialState: AppState = {
  engine: {
    status: "idle",
    modelId: null,
    device: null,
    loadedBytes: 0,
    totalBytes: 0,
    error: null,
  },
  audio: {
    status: "idle",
    chunkIndex: 0,
    chunkTotal: 0,
    position: 0,
    duration: 0,
    error: null,
  },
};

export const appStore = createStore<AppState>(initialState);

/** Live audio levels for visuals (read every frame, not reactive). */
export const analyserLevels = { level: 0, bands: new Float32Array(16) };
