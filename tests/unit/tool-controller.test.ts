import { afterEach, describe, expect, it } from "vitest";
import { fakeModel } from "../../src/tool/catalog";
import { isBusy, sentenceStart, type Phase } from "../../src/tool/controller";
import { makeRig, until, type Rig } from "../helpers/tool";

let rig: Rig;
afterEach(() => rig?.controller.dispose());
const phases = (r: Rig): Phase[] => {
  const seen: Phase[] = [];
  r.controller.store.subscribe(() => {
    const p = r.controller.state.phase;
    if (seen[seen.length - 1] !== p) seen.push(p);
  });
  return seen;
};
const longText =
  Array.from(
    { length: 6 },
    (_, i) =>
      `Sentence number ${i + 1} is long enough to become a chunk of its own`,
  ).join(". ") + ".";

describe("ToolController: happy path", () => {
  it("not cached: downloads with progress, prepares, starts, plays, finishes with stats", async () => {
    rig = makeRig();
    const seen = phases(rig);
    await rig.controller.init();
    expect(rig.controller.state.cached).toBe(false);
    const run = rig.controller.speak();
    await until(() => rig.controller.state.phase === "downloading");
    await run;
    await until(() => rig.controller.state.phase === "playing");
    expect(rig.controller.state.cached).toBe(true);
    expect(rig.controller.state.totalBytes).toBe(40_000_000);
    expect(rig.controller.state.device).toBe("webgpu");
    expect(rig.controller.state.hasAudio).toBe(true);
    rig.finishPlayback();
    await until(() => rig.controller.state.phase === "done");
    const s = rig.controller.state.stats!;
    expect(s.audioSeconds).toBeGreaterThan(0.5);
    expect(s.device).toBe("webgpu");
    expect(seen).toEqual(
      expect.arrayContaining([
        "downloading",
        "preparing",
        "starting",
        "playing",
        "done",
      ]),
    );
    expect(seen.indexOf("downloading")).toBeLessThan(seen.indexOf("preparing"));
  });

  it("cached model skips the download and goes straight to preparing", async () => {
    rig = makeRig();
    rig.cache.add("fake");
    await rig.controller.init();
    const seen = phases(rig);
    await rig.controller.speak();
    await until(() => rig.controller.state.phase === "playing");
    expect(seen).not.toContain("downloading");
    expect(seen).toContain("preparing");
  });

  it("empty text does nothing; text is cut at the limit", async () => {
    rig = makeRig({ text: "   " });
    await rig.controller.speak();
    expect(rig.controller.state.phase).toBe("idle");
    rig.controller.setText("x".repeat(rig.controller.textLimit + 50));
    expect(rig.controller.state.text).toHaveLength(rig.controller.textLimit);
  });

  it("a second Speak while busy is ignored", async () => {
    rig = makeRig({ text: longText, fake: { chunkDelayMs: 20 } });
    rig.cache.add("fake");
    await rig.controller.init();
    const first = rig.controller.speak();
    await until(() => isBusy(rig.controller.state.phase));
    await rig.controller.speak();
    await first;
    await until(() => rig.controller.state.chunkTotal > 0);
    expect(rig.controller.state.chunkTotal).toBeGreaterThan(1);
  });

  it("tracks generated chunks and duration while streaming", async () => {
    rig = makeRig({ text: longText, fake: { chunkDelayMs: 5 } });
    await rig.controller.speak();
    await until(
      () =>
        rig.controller.state.chunkIndex === rig.controller.state.chunkTotal &&
        rig.controller.state.chunkTotal > 1,
    );
    expect(rig.controller.state.duration).toBeGreaterThan(2);
  });
});

describe("ToolController: cancel, pause", () => {
  it("cancel during the download returns to idle without an error and keeps the model uncached", async () => {
    rig = makeRig({ fake: { downloadMs: 2000 } });
    const run = rig.controller.speak();
    await until(() => rig.controller.state.phase === "downloading");
    rig.controller.stop();
    await run;
    expect(rig.controller.state.phase).toBe("idle");
    expect(rig.controller.state.error).toBeNull();
    expect(rig.controller.state.cached).toBe(false);
    expect(rig.controller.state.hasAudio).toBe(false);
  });

  it("stop during generation keeps what was generated downloadable", async () => {
    rig = makeRig({ text: longText, fake: { chunkDelayMs: 30 } });
    rig.cache.add("fake");
    await rig.controller.init();
    const run = rig.controller.speak();
    await until(() => rig.controller.state.phase === "playing");
    rig.controller.stop();
    await run;
    expect(rig.controller.state.phase).toBe("idle");
    expect(rig.controller.state.hasAudio).toBe(true);
    await rig.controller.download("wav");
    expect(rig.saved).toHaveLength(1);
  });

  it("pause and resume follow the player", async () => {
    rig = makeRig({ text: longText, fake: { chunkDelayMs: 20 } });
    rig.cache.add("fake");
    await rig.controller.init();
    void rig.controller.speak();
    await until(() => rig.controller.state.phase === "playing");
    await rig.controller.togglePause();
    expect(rig.controller.state.phase).toBe("paused");
    await rig.controller.togglePause();
    expect(rig.controller.state.phase).toBe("playing");
  });
});

describe("ToolController: failures", () => {
  it("GPU self-check failure: remembers it, switches to the processor, notifies, and still plays", async () => {
    rig = makeRig({ fake: { failLoad: "gpu-selfcheck-failed" } });
    await rig.controller.speak();
    await until(() => rig.controller.state.phase === "playing");
    expect(rig.controller.state.device).toBe("wasm");
    expect(rig.controller.state.notice).toEqual({ kind: "gpu-fallback" });
    expect(
      [...rig.kv.data.keys()].some((k) => k.startsWith("gpu-failed:fake")),
    ).toBe(true);
  });

  it("out of memory: error with a code, and removing the downloaded model clears it", async () => {
    rig = makeRig({ fake: { failLoad: "out-of-memory" } });
    await rig.controller.speak();
    expect(rig.controller.state.phase).toBe("error");
    expect(rig.controller.state.error).toMatchObject({
      kind: "oom",
      code: "E-OOM",
    });
    await rig.controller.removeDownloaded("fake");
    expect(rig.controller.state.error).toBeNull();
  });

  it("download failure is reported and Try again works", async () => {
    rig = makeRig({ fake: { failLoad: "download-failed" } });
    await rig.controller.speak();
    expect(rig.controller.state.error).toMatchObject({
      kind: "download",
      code: "E-DOWNLOAD",
    });
    expect(rig.controller.state.cached).toBe(false);
    rig.controller.clearError();
    expect(rig.controller.state.phase).toBe("idle");
  });

  it("synthesis failure midway is an error, not a hang", async () => {
    rig = makeRig({ text: longText, fake: { failSpeakAfter: 1 } });
    rig.cache.add("fake");
    await rig.controller.init();
    await rig.controller.speak();
    await until(() => rig.controller.state.phase === "error");
    expect(rig.controller.state.error?.code).toBe("E-SPEAK");
  });

  it("offline without the model: clear message, no engine started; coming online clears it", async () => {
    rig = makeRig({ online: false });
    await rig.controller.speak();
    expect(rig.controller.state.error).toMatchObject({
      kind: "offline",
      code: "E-OFFLINE",
    });
    rig.setOnline(true);
    expect(rig.controller.state.error).toBeNull();
    expect(rig.controller.state.phase).toBe("idle");
  });

  it("offline with the cached model works", async () => {
    rig = makeRig({ online: false });
    rig.cache.add("fake");
    await rig.controller.init();
    await rig.controller.speak();
    await until(() => rig.controller.state.phase === "playing");
    expect(rig.controller.state.online).toBe(false);
  });

  it("no WebGPU: uses the processor without any notice", async () => {
    rig = makeRig({ probe: { webgpu: false } });
    await rig.controller.speak();
    await until(() => rig.controller.state.phase === "playing");
    expect(rig.controller.state.device).toBe("wasm");
    expect(rig.controller.state.notice).toBeNull();
  });

  it("'cpu' preference forces the processor", async () => {
    rig = makeRig();
    rig.controller.setDevicePreference("cpu");
    await rig.controller.speak();
    await until(() => rig.controller.state.phase === "playing");
    expect(rig.controller.state.device).toBe("wasm");
    expect(rig.kv.data.get("device-pref")).toBe("cpu");
  });
});

describe("ToolController: slow device hint", () => {
  it("measured real-time factor above 1 shows the note, with the smaller model as the suggestion", async () => {
    const big = {
      ...fakeModel(100_000_000),
      id: "big",
      name: "Big",
      fake: false,
      languages: ["en-US"],
    };
    const small = {
      ...fakeModel(20_000_000),
      id: "small",
      name: "Small",
      fake: false,
      languages: ["en-US"],
    };
    rig = makeRig({
      models: [big, small],
      text: longText,
      fake: { chunkDelayMs: 5, downloadMs: 10 },
      now: () => Date.now() * 10_000, // a device 10000x slower than the real clock
    });
    rig.cache.add("big");
    await rig.controller.init();
    await rig.controller.selectVoice("big", "fake-a");
    void rig.controller.speak();
    await until(() => rig.controller.state.chunkTotal > 0);
    await until(
      () => rig.controller.state.chunkIndex === rig.controller.state.chunkTotal,
      10_000,
    );
    rig.finishPlayback();
    await until(() => rig.controller.state.phase === "done", 10_000);
    const n = rig.controller.state.notice;
    expect(n?.kind).toBe("slow");
    expect(n && n.kind === "slow" ? n.suggestion : undefined).toEqual({
      modelId: "small",
      name: "Small",
    });
  }, 20_000);
});

describe("ToolController: voices and settings", () => {
  it("switching to another model's voice restores that model's settings and carries speed over", async () => {
    const a = fakeModel(10_000_000);
    const b = {
      ...fakeModel(20_000_000),
      id: "other",
      name: "Other",
      settings: [
        {
          key: "speed",
          label: "Speed",
          type: "range" as const,
          min: 0.8,
          max: 1.2,
          step: 0.1,
          default: 1,
        },
      ],
      voices: [{ ...fakeModel().voices[0]!, id: "o1", name: "O1" }],
    };
    rig = makeRig({ models: [a, b] });
    rig.controller.setSetting("speed", 1.9);
    await rig.controller.selectVoice("other", "o1");
    expect(rig.controller.state.modelId).toBe("other");
    expect(rig.controller.state.settings["speed"]).toBe(1.2); // clamped
    expect(rig.controller.state.recent[0]).toBe("other:o1");
    await rig.controller.selectVoice("fake", "fake-b");
    expect(rig.controller.state.modelId).toBe("fake");
    expect(JSON.parse(rig.kv.data.get("settings:fake")!)).toEqual({
      speed: 1.9,
    });
  });

  it("reset restores defaults", () => {
    rig = makeRig();
    rig.controller.setSetting("speed", 1.7);
    rig.controller.resetSettings();
    expect(rig.controller.state.settings["speed"]).toBe(1);
  });
});

describe("ToolController: export", () => {
  it("exports WAV and MP3 with the right names and types, and does nothing without audio", async () => {
    rig = makeRig();
    await rig.controller.download("wav");
    expect(rig.saved).toHaveLength(0);
    await rig.controller.speak();
    await until(() => rig.controller.state.phase === "playing");
    rig.finishPlayback();
    await until(() => rig.controller.state.phase === "done");
    await rig.controller.download("wav");
    await rig.controller.download("mp3");
    expect(rig.saved.map((f) => [f.name, f.mime])).toEqual([
      ["fake-fake-a.wav", "audio/wav"],
      ["fake-fake-a.mp3", "audio/mpeg"],
    ]);
    expect(String.fromCharCode(...rig.saved[0]!.bytes.slice(0, 4))).toBe(
      "RIFF",
    );
  });

  it("removing the downloaded model marks it uncached", async () => {
    rig = makeRig();
    rig.cache.add("fake");
    await rig.controller.init();
    expect(rig.controller.state.cached).toBe(true);
    expect(await rig.controller.listDownloaded()).toHaveLength(1);
    await rig.controller.removeDownloaded("fake");
    expect(rig.controller.state.cached).toBe(false);
  });
});

describe("ToolController: word timeline and replay", () => {
  const sentences = Array.from(
    { length: 4 },
    (_, i) =>
      `Sentence number ${i + 1} is long enough to become a chunk of its own`,
  );
  const text = sentences.join(". ") + ".";

  const finish = async (r: Rig) => {
    await until(
      () =>
        r.controller.state.chunkTotal === 4 &&
        r.controller.state.chunkIndex === 4,
    );
    r.finishPlayback();
    await until(() => r.controller.state.phase === "done");
  };

  it("the timeline grows with each chunk and ends where the audio ends", async () => {
    rig = makeRig({ text, fake: { chunkDelayMs: 5 } });
    await rig.controller.speak();
    await finish(rig);
    const tl = rig.controller.state.timeline;
    expect(tl.chunks).toHaveLength(4);
    expect(tl.chunks[3]!.t1).toBeCloseTo(rig.controller.state.duration, 3);
    expect(tl.words.length).toBeGreaterThan(30);
    expect(tl.words[0]!.start).toBe(0);
    expect(text.slice(tl.words[3]!.start, tl.words[3]!.end)).toBe("is");
    expect(rig.controller.state.generatedText).toBe(text);
  });

  it("uses the engine's word timings when it reports them", async () => {
    rig = makeRig({ text, fake: { chunkDelayMs: 5, words: true } });
    await rig.controller.speak();
    await finish(rig);
    const first = rig.controller.state.timeline.words[0]!;
    // The fake's first word "Sentence" lasts 0.09 + 0.055 * 8 s plus a 0.06 s gap: not the syllable estimate.
    expect(first.t1).toBeCloseTo(0.09 + 0.055 * 8 + 0.06, 5);
  });

  it("replays from the clicked sentence at once from the audio it already has", async () => {
    rig = makeRig({ text, fake: { chunkDelayMs: 5 } });
    await rig.controller.speak();
    await finish(rig);
    const before = rig.audio.sources.length;
    const offset = text.indexOf("Sentence number 3") + 5;
    await rig.controller.replayFrom(offset);
    expect(rig.controller.state.phase).toBe("playing");
    expect(rig.audio.sources.length - before).toBe(2); // sentences 3 and 4 only
    const tl = rig.controller.state.timeline;
    expect(tl.chunks.map((c) => c.index)).toEqual([2, 3]);
    expect(tl.words[0]!.start).toBe(text.indexOf("Sentence number 3"));
    expect(tl.chunks[0]!.t0).toBe(0);
    rig.finishPlayback();
    await until(() => rig.controller.state.phase === "done");
    // An earlier sentence can be replayed again afterwards.
    await rig.controller.replayFrom(2);
    expect(rig.controller.state.timeline.chunks.map((c) => c.index)).toEqual([
      0, 1, 2, 3,
    ]);
  });

  it("without all the audio it generates again from that sentence", async () => {
    rig = makeRig({ text, fake: { chunkDelayMs: 30 } });
    rig.cache.add("fake");
    await rig.controller.init();
    void rig.controller.speak();
    await until(() => rig.controller.state.chunkIndex === 1);
    const offset = text.indexOf("Sentence number 3") + 3;
    await rig.controller.replayFrom(offset);
    await until(
      () =>
        rig.controller.state.chunkTotal > 0 &&
        rig.controller.state.generatedText === text &&
        rig.controller.state.timeline.chunks.length > 0,
    );
    await until(
      () => rig.controller.state.chunkIndex === rig.controller.state.chunkTotal,
    );
    const tl = rig.controller.state.timeline;
    expect(tl.chunks).toHaveLength(2); // sentences 3 and 4
    expect(tl.chunks[0]!.start).toBe(text.indexOf("Sentence number 3"));
    expect(tl.words[tl.words.length - 1]!.end).toBe(text.length);
  });

  it("does nothing when the text has changed since the audio was made", async () => {
    rig = makeRig({ text, fake: { chunkDelayMs: 5 } });
    await rig.controller.speak();
    await finish(rig);
    rig.controller.setText(text + " More.");
    const before = rig.audio.sources.length;
    await rig.controller.replayFrom(5);
    expect(rig.audio.sources.length).toBe(before);
    expect(rig.controller.state.phase).toBe("done");
  });

  it("sentenceStart snaps an offset back to the start of its sentence", () => {
    const t = "One two. Three four. Five six.";
    expect(sentenceStart(t, 0)).toBe(0);
    expect(sentenceStart(t, 5)).toBe(0);
    expect(sentenceStart(t, 12)).toBe(9);
    expect(sentenceStart(t, 28)).toBe(21);
    expect(sentenceStart("", 3)).toBe(0);
  });
});
