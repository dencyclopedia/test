// Worker entry for Supertonic 3. The ONNX Runtime files are self-hosted (never a third-party CDN).
import { serveAdapter, type ServerScope } from "../../core/engine-worker";
import { SupertonicAdapter, type OrtRuntime } from "./adapter";

interface WorkerOptions {
  /** Where the weights live. */
  weightsBase: string;
  /** Where the ONNX Runtime .wasm/.mjs files live. */
  runtimeBase: string;
}
const opts = JSON.parse(self.name || "{}") as WorkerOptions;

async function loadRuntime(device: "webgpu" | "wasm"): Promise<OrtRuntime> {
  const ort =
    device === "webgpu"
      ? await import("onnxruntime-web/webgpu")
      : await import("onnxruntime-web/wasm");
  ort.env.wasm.wasmPaths = opts.runtimeBase.replace(/\/?$/, "/");
  ort.env.wasm.numThreads = 1; // no cross-origin isolation, so no threads
  ort.env.wasm.proxy = false;
  return ort as unknown as OrtRuntime;
}

serveAdapter(
  new SupertonicAdapter({
    loadRuntime,
    baseUrl: opts.weightsBase,
    hasWebGPU: () => typeof navigator !== "undefined" && "gpu" in navigator,
  }),
  self as unknown as ServerScope,
);
