import { describe, expect, it } from "vitest";
import {
  errorText,
  eta,
  liveText,
  speakLabel,
  statusText,
} from "../../src/islands/tool/format";
import { fakeModel } from "../../src/tool/catalog";
import { makeRig } from "../helpers/tool";

const base = () => ({ ...makeRig().controller.state });
const model = fakeModel(82_000_000);

describe("tool text", () => {
  it("the Speak label shows the download size until the model is cached", () => {
    expect(speakLabel({ ...base(), cached: false }, model)).toBe(
      "Download 82 MB and speak",
    );
    expect(speakLabel({ ...base(), cached: true }, model)).toBe("Speak");
    expect(speakLabel({ ...base(), cached: true, phase: "done" }, model)).toBe(
      "Speak again",
    );
    expect(speakLabel({ ...base(), cached: false, phase: "done" }, model)).toBe(
      "Download 82 MB and speak",
    );
  });
  it("status lines", () => {
    expect(
      statusText({
        ...base(),
        phase: "downloading",
        loadedBytes: 41_000_000,
        totalBytes: 82_000_000,
      }),
    ).toBe("Downloading 41.0 of 82.0 MB");
    expect(statusText({ ...base(), phase: "preparing" })).toBe(
      "Getting the voice ready…",
    );
    expect(
      statusText({
        ...base(),
        phase: "done",
        stats: { audioSeconds: 12.4, generationSeconds: 2.1, device: "webgpu" },
      }),
    ).toBe("Generated 12.4 s of audio in 2.1 s (WebGPU)");
    expect(statusText({ ...base(), phase: "idle" })).toBe("");
  });
  it("screen-reader text moves in 10% steps", () => {
    expect(
      liveText({
        ...base(),
        phase: "downloading",
        loadedBytes: 49,
        totalBytes: 100,
      }),
    ).toBe("Downloading 40%");
    expect(
      liveText({
        ...base(),
        phase: "downloading",
        loadedBytes: 50,
        totalBytes: 100,
      }),
    ).toBe("Downloading 50%");
    expect(
      liveText({ ...base(), phase: "playing", chunkIndex: 2, chunkTotal: 5 }),
    ).toBe("Playing");
  });
  it("ETA wording", () => {
    expect(eta(null)).toBe("");
    expect(eta(2)).toBe("a few seconds left");
    expect(eta(42)).toBe("about 40 s left");
    expect(eta(200)).toBe("about 4 min left");
  });
  it("every error kind has a title, a body and at least one action", () => {
    for (const kind of [
      "oom",
      "download",
      "unsupported",
      "offline",
      "unknown",
    ] as const) {
      const t = errorText({ kind, code: "X" });
      expect(t.title && t.body).toBeTruthy();
      expect(t.actions.length).toBeGreaterThan(0);
    }
    expect(errorText({ kind: "oom", code: "X" }).actions).toContain("space");
  });
});
