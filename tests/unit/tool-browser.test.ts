import { describe, expect, it } from "vitest";
import { pickInitial, readUrlParams } from "../../src/tool/browser";
import { fakeModel } from "../../src/tool/catalog";
import { memoryKv } from "../helpers/tool";

describe("URL params", () => {
  it("reads voice and text; the fake engine options only when allowed", () => {
    const q = `?voice=fake:fake-b&text=Hello%20there&fake=${encodeURIComponent('{"downloadMs":5}')}`;
    expect(readUrlParams(q, true)).toEqual({
      voice: "fake:fake-b",
      text: "Hello there",
      fake: { downloadMs: 5 },
    });
    expect(readUrlParams(q, false).fake).toEqual({});
    expect(readUrlParams("?fake=%7Bnope", true).fake).toEqual({});
    expect(readUrlParams("", true)).toEqual({
      voice: null,
      text: null,
      fake: {},
    });
  });
});

describe("initial voice", () => {
  const cat = [fakeModel()];
  it("uses the URL voice, then the remembered voice, then the first voice", () => {
    const kv = memoryKv();
    expect(pickInitial(cat, "fake:fake-c", kv)).toEqual({
      modelId: "fake",
      voiceId: "fake-c",
    });
    kv.setItem("voice", "fake:fake-b");
    expect(pickInitial(cat, null, kv)).toEqual({
      modelId: "fake",
      voiceId: "fake-b",
    });
    expect(pickInitial(cat, "nope:nada", null)).toEqual({
      modelId: "fake",
      voiceId: "fake-a",
    });
  });
  it("throws when there are no models", () => {
    expect(() => pickInitial([], null, null)).toThrow();
  });
});
