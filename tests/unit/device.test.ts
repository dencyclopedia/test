import { describe, expect, it } from "vitest";
import {
  clearGpuFailed,
  gpuFailedKey,
  hasGpuFailed,
  markGpuFailed,
  pickDevice,
  probeDevice,
  type KeyValueStore,
} from "../../src/core/device";

const kv = (): KeyValueStore & { data: Map<string, string> } => {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
};

describe("probeDevice", () => {
  it("detects WebGPU, WASM, memory, cores and isolation", async () => {
    const info = await probeDevice({
      navigator: {
        gpu: { requestAdapter: async () => ({}) },
        deviceMemory: 8,
        hardwareConcurrency: 12,
        userAgent: "Mozilla/5.0 (X11; Linux x86_64)",
      },
      WebAssembly: {},
      crossOriginIsolated: false,
    });
    expect(info).toEqual({
      webgpu: true,
      wasm: true,
      mobile: false,
      memoryGB: 8,
      cores: 12,
      crossOriginIsolated: false,
    });
  });

  it("treats a null adapter or a throwing probe as no WebGPU", async () => {
    expect(
      (
        await probeDevice({
          navigator: { gpu: { requestAdapter: async () => null } },
          WebAssembly: {},
        })
      ).webgpu,
    ).toBe(false);
    expect(
      (
        await probeDevice({
          navigator: {
            gpu: { requestAdapter: async () => Promise.reject(new Error("x")) },
          },
          WebAssembly: {},
        })
      ).webgpu,
    ).toBe(false);
    expect((await probeDevice({ navigator: {}, WebAssembly: {} })).webgpu).toBe(
      false,
    );
  });

  it("detects mobile from client hints, user agent and iPadOS", async () => {
    expect(
      (await probeDevice({ navigator: { userAgentData: { mobile: true } } }))
        .mobile,
    ).toBe(true);
    expect(
      (
        await probeDevice({
          navigator: { userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0)" },
        })
      ).mobile,
    ).toBe(true);
    expect(
      (
        await probeDevice({
          navigator: {
            userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X)",
            maxTouchPoints: 5,
          },
        })
      ).mobile,
    ).toBe(true);
    expect(
      (
        await probeDevice({
          navigator: {
            userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X)",
            maxTouchPoints: 0,
          },
        })
      ).mobile,
    ).toBe(false);
  });

  it("reports missing WebAssembly and unknown memory as such", async () => {
    const info = await probeDevice({ navigator: {} });
    expect(info).toMatchObject({ wasm: false, memoryGB: null, cores: null });
  });
});

describe("pickDevice", () => {
  const both = { webgpu: true, wasm: true };
  it("prefers WebGPU in auto", () =>
    expect(pickDevice({ info: both, engine: both })).toBe("webgpu"));
  it("falls back to WASM after a remembered GPU failure", () =>
    expect(pickDevice({ info: both, engine: both, gpuFailed: true })).toBe(
      "wasm",
    ));
  it("'cpu' forces WASM", () =>
    expect(pickDevice({ info: both, engine: both, preference: "cpu" })).toBe(
      "wasm",
    ));
  it("'gpu' retries WebGPU even after a failure", () =>
    expect(
      pickDevice({
        info: both,
        engine: both,
        preference: "gpu",
        gpuFailed: true,
      }),
    ).toBe("webgpu"));
  it("uses WASM when the browser has no WebGPU", () =>
    expect(
      pickDevice({ info: { webgpu: false, wasm: true }, engine: both }),
    ).toBe("wasm"));
  it("uses WASM when the engine has no WebGPU path", () =>
    expect(
      pickDevice({ info: both, engine: { webgpu: false, wasm: true } }),
    ).toBe("wasm"));
  it("uses WebGPU after a failure if WASM is impossible", () =>
    expect(
      pickDevice({
        info: both,
        engine: { webgpu: true, wasm: false },
        gpuFailed: true,
      }),
    ).toBe("webgpu"));
  it("returns null when nothing works", () => {
    expect(
      pickDevice({ info: { webgpu: false, wasm: false }, engine: both }),
    ).toBeNull();
    expect(
      pickDevice({
        info: both,
        engine: { webgpu: false, wasm: false },
        preference: "cpu",
      }),
    ).toBeNull();
  });
});

describe("remembering GPU failures", () => {
  it("round-trips per model revision, and survives blocked storage", () => {
    const s = kv();
    expect(hasGpuFailed(s, "kokoro-82m", "abc")).toBe(false);
    markGpuFailed(s, "kokoro-82m", "abc");
    expect(s.data.has("gpu-failed:kokoro-82m:abc")).toBe(true);
    expect(gpuFailedKey("kokoro-82m", "abc")).toBe("gpu-failed:kokoro-82m:abc");
    expect(hasGpuFailed(s, "kokoro-82m", "abc")).toBe(true);
    expect(hasGpuFailed(s, "kokoro-82m", "def")).toBe(false); // a new revision gets a fresh try
    clearGpuFailed(s, "kokoro-82m", "abc");
    expect(hasGpuFailed(s, "kokoro-82m", "abc")).toBe(false);

    const blocked: KeyValueStore = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
      removeItem: () => {
        throw new Error("blocked");
      },
    };
    expect(() => markGpuFailed(blocked, "m", "r")).not.toThrow();
    expect(hasGpuFailed(blocked, "m", "r")).toBe(false);
    expect(hasGpuFailed(null, "m", "r")).toBe(false);
  });
});
