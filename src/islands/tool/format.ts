// Plain-language text for the tool's states (docs/DESIGN.md §7.3). Kept out of the components so
// it can be unit-tested and, later, moved to i18n keys.
import { formatBytes, type ToolModel } from "../../tool/catalog";
import type { ToolError, ToolState } from "../../tool/controller";

const mb = (n: number) => (n / 1e6).toFixed(n >= 1e8 ? 0 : 1);

export function languageName(tag: string): string {
  try {
    return (
      new Intl.DisplayNames(["en"], {
        type: "language",
        languageDisplay: "dialect",
      }).of(tag) ?? tag
    );
  } catch {
    return tag;
  }
}

export function deviceName(d: ToolState["device"]): string {
  return d === "webgpu" ? "WebGPU" : d === "wasm" ? "the processor" : "";
}

export function eta(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds)) return "";
  if (seconds < 5) return "a few seconds left";
  if (seconds < 90) return `about ${Math.round(seconds / 5) * 5} s left`;
  return `about ${Math.ceil(seconds / 60)} min left`;
}

/** The visible status line. */
export function statusText(s: ToolState): string {
  switch (s.phase) {
    case "downloading":
      return `Downloading ${mb(s.loadedBytes)} of ${mb(s.totalBytes)} MB`;
    case "preparing":
      return "Getting the voice ready…";
    case "starting":
      return "Starting…";
    case "playing":
      return s.chunkTotal > 1
        ? `Playing · generated ${s.chunkIndex} of ${s.chunkTotal} parts`
        : "Playing";
    case "paused":
      return "Paused";
    case "done":
      return s.stats
        ? `Generated ${s.stats.audioSeconds.toFixed(1)} s of audio in ${s.stats.generationSeconds.toFixed(1)} s (${s.stats.device === "webgpu" ? "WebGPU" : "processor"})`
        : "Done";
    default:
      return "";
  }
}

/** The text announced to screen readers: coarse on purpose (10% steps) so it is not chatty. */
export function liveText(s: ToolState): string {
  if (s.phase === "downloading") {
    const pct = s.totalBytes
      ? Math.floor((s.loadedBytes / s.totalBytes) * 10) * 10
      : 0;
    return `Downloading ${pct}%`;
  }
  if (s.phase === "playing") return "Playing";
  if (s.phase === "error") return "";
  return statusText(s).replace(/ · generated.*$/, "");
}

export function speakLabel(s: ToolState, model: ToolModel): string {
  if (!s.cached && model.bytes > 0)
    return `Download ${formatBytes(model.bytes)} and speak`;
  if (s.phase === "done") return "Speak again";
  return "Speak";
}

export interface ErrorText {
  title: string;
  body: string;
  actions: ("retry" | "voice" | "space")[];
}

export function errorText(e: ToolError): ErrorText {
  switch (e.kind) {
    case "oom":
      return {
        title: "Not enough memory or storage",
        body: "This voice needs more memory or storage than is free right now. Free up space, or try a smaller voice.",
        actions: ["space", "voice"],
      };
    case "download":
      return {
        title: "The download did not finish",
        body: "Check your connection and try again. A download that stopped halfway is not kept.",
        actions: ["retry", "voice"],
      };
    case "unsupported":
      return {
        title: "This voice cannot run in this browser",
        body: "Your browser has neither WebGPU nor WebAssembly support for this voice. Try another voice or a current browser.",
        actions: ["voice"],
      };
    case "offline":
      return {
        title: "You are offline",
        body: "Connect to download this voice once. After that it works without a connection.",
        actions: ["retry"],
      };
    default:
      return {
        title: "Something went wrong",
        body: "The voice stopped unexpectedly. You can try again or use another voice.",
        actions: ["retry", "voice"],
      };
  }
}
