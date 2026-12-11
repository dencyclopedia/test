// Device probe and the choice between WebGPU and WASM (PLAN.md §5.5).
import type { Capabilities, Device } from "./adapter";

export interface DeviceInfo {
  webgpu: boolean;
  wasm: boolean;
  mobile: boolean;
  /** navigator.deviceMemory (GB, capped at 8 by browsers) or null when unavailable. */
  memoryGB: number | null;
  cores: number | null;
  /** Always false on this site (no cross-origin isolation, so WASM is single-threaded). */
  crossOriginIsolated: boolean;
}

/** What the probe needs from the environment; defaults to the real globals. */
export interface DeviceEnv {
  navigator?: {
    gpu?: { requestAdapter(): Promise<unknown | null> };
    deviceMemory?: number;
    hardwareConcurrency?: number;
    userAgent?: string;
    userAgentData?: { mobile?: boolean };
    maxTouchPoints?: number;
  };
  WebAssembly?: unknown;
  crossOriginIsolated?: boolean;
}

export async function probeDevice(
  env: DeviceEnv = globalThis as unknown as DeviceEnv,
): Promise<DeviceInfo> {
  const nav = env.navigator;
  let webgpu: boolean;
  try {
    webgpu = !!nav?.gpu && (await nav.gpu.requestAdapter()) != null;
  } catch {
    webgpu = false;
  }
  const ua = nav?.userAgent ?? "";
  const mobile =
    nav?.userAgentData?.mobile ??
    (/Android|iPhone|iPad|iPod|Mobile/i.test(ua) ||
      (/Macintosh/.test(ua) && (nav?.maxTouchPoints ?? 0) > 1));
  return {
    webgpu,
    wasm: typeof env.WebAssembly === "object" && env.WebAssembly !== null,
    mobile,
    memoryGB: nav?.deviceMemory ?? null,
    cores: nav?.hardwareConcurrency ?? null,
    crossOriginIsolated: env.crossOriginIsolated === true,
  };
}

// --- remembering GPU failures (a failed GPU self-check must not be retried every visit) --------

export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const gpuFailedKey = (modelId: string, revision: string) =>
  `gpu-failed:${modelId}:${revision}`;

export function hasGpuFailed(
  store: KeyValueStore | null,
  modelId: string,
  revision: string,
): boolean {
  try {
    return store?.getItem(gpuFailedKey(modelId, revision)) === "1";
  } catch {
    return false;
  }
}
export function markGpuFailed(
  store: KeyValueStore | null,
  modelId: string,
  revision: string,
): void {
  try {
    store?.setItem(gpuFailedKey(modelId, revision), "1");
  } catch {
    /* storage blocked: the failure is simply not remembered */
  }
}
export function clearGpuFailed(
  store: KeyValueStore | null,
  modelId: string,
  revision: string,
): void {
  try {
    store?.removeItem(gpuFailedKey(modelId, revision));
  } catch {
    /* ignore */
  }
}

export type DevicePreference = "auto" | "cpu" | "gpu";

export interface PickInput {
  info: Pick<DeviceInfo, "webgpu" | "wasm">;
  /** What this engine supports (from Adapter.capabilities()). */
  engine: Capabilities;
  preference?: DevicePreference;
  /** A WebGPU self-check failed earlier for this model revision. */
  gpuFailed?: boolean;
}

/**
 * Choose where to run. "auto" prefers WebGPU unless it failed before; "cpu" forces WASM;
 * "gpu" retries WebGPU even after a failure ("Use graphics card again"). Null means the engine
 * cannot run on this device at all.
 */
export function pickDevice({
  info,
  engine,
  preference = "auto",
  gpuFailed = false,
}: PickInput): Device | null {
  const canGpu = info.webgpu && engine.webgpu;
  const canCpu = info.wasm && engine.wasm;
  if (preference === "cpu") return canCpu ? "wasm" : null;
  if (preference === "gpu") return canGpu ? "webgpu" : canCpu ? "wasm" : null;
  if (canGpu && !gpuFailed) return "webgpu";
  return canCpu ? "wasm" : canGpu ? "webgpu" : null;
}
