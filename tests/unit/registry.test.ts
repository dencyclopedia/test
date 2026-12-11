import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { checkRegistry } from "../../scripts/lib/registry-check.ts";
import {
  computeCounts,
  modelPageSlugs,
  registry,
  visibleModels,
} from "../../src/core/registry";
import type { Model, Registry } from "../../src/core/registry-types";

const real = JSON.parse(
  readFileSync(new URL("../../registry/models.json", import.meta.url), "utf8"),
);
const clone = <T>(x: T): T => structuredClone(x);

const HASH = "a".repeat(40);
const SHA = "b".repeat(64);

/** A minimal model that is valid and shipped. */
function shipped(over: Partial<Model> = {}): Model {
  return {
    id: "test-model",
    name: "Test",
    family: "kokoro",
    pageSlug: "test",
    engine: "kokoro",
    version: "1",
    status: "stable",
    upstreamStatus: "maintained",
    source: {
      homepage: "https://example.com",
      repo: "https://example.com/r",
      revision: HASH,
    },
    weights: [
      {
        file: "m.onnx",
        url: "https://models.example.com/m.onnx",
        bytes: 10,
        sha256: SHA,
        variant: "wasm-q8",
      },
    ],
    sampleRate: 24000,
    device: { webgpu: "supported", wasm: "supported", minMemoryMB: 512 },
    languages: ["en-US", "en-GB"],
    license: {
      id: "Apache-2.0",
      url: "https://example.com/l",
      commercialUse: true,
      attribution: null,
      restrictions: null,
    },
    settings: [],
    voices: [
      {
        id: "v1",
        name: "V1",
        languages: ["en-US"],
        accent: "American",
        gender: "female",
        genderAsPublished: "F",
        license: { id: "Apache-2.0", commercialUse: true, attribution: null },
        sample: "samples/test/v1.mp3",
        sampleText: null,
        measured: null,
      },
    ],
    ...over,
  };
}
const reg = (...models: Model[]): Registry => ({ models });

describe("the real registry", () => {
  it("passes every check", () => {
    expect(checkRegistry(real)).toEqual([]);
  });

  it("has every planned candidate, all hidden until their spike passes", () => {
    const ids = real.models.map((m: Model) => m.id);
    for (const id of [
      "kokoro-82m",
      "supertonic-3",
      "kitten-tts-2-mini",
      "phonon-31m-en",
      "pocket-tts",
      "piper",
      "espeak-ng",
    ]) {
      expect(ids).toContain(id);
    }
    expect(real.models.every((m: Model) => m.status === "hidden")).toBe(true);
  });

  it("never lists the excluded models", () => {
    const text = JSON.stringify(real.models.map((m: Model) => m.id));
    for (const banned of ["40m", "1.7b", 'kitten-tts-2"', "xtts", "expresso"])
      expect(text).not.toContain(banned);
  });

  it("lists 54 Kokoro voices as in the pinned upstream VOICES.md", () => {
    const k = real.models.find((m: Model) => m.id === "kokoro-82m") as Model;
    expect(k.voices).toHaveLength(54);
    expect(k.voices.filter((v) => v.languages[0] === "en-US")).toHaveLength(20);
  });
});

describe("checkRegistry accepts a valid shipped model", () => {
  it("returns no errors", () => {
    expect(checkRegistry(reg(shipped()), { requireSamples: true })).toEqual([]);
  });
});

describe("checkRegistry rejects broken entries", () => {
  const bad = (m: Model, expected: RegExp, opts = {}) => {
    const errors = checkRegistry(reg(m), opts);
    expect(errors.join("\n")).toMatch(expected);
  };

  it("missing license data", () => {
    const m = clone(shipped()) as Partial<Model>;
    delete m.license;
    expect(checkRegistry(reg(m as Model)).join("\n")).toMatch(/license/);
    const v = shipped();
    delete (v.voices[0] as Partial<Model["voices"][0]>).license;
    expect(checkRegistry(reg(v)).join("\n")).toMatch(/license/);
  });

  it("a branch name instead of a commit hash", () =>
    bad(
      shipped({
        source: {
          homepage: "https://e.com",
          repo: "https://e.com/r",
          revision: "main",
        },
      }),
      /40-character commit hash/,
    ));
  it("a short commit hash", () =>
    bad(
      shipped({
        source: {
          homepage: "https://e.com",
          repo: "https://e.com/r",
          revision: "abc1234",
        },
      }),
      /40-character commit hash/,
    ));
  it("a shipped model without a pinned revision", () =>
    bad(
      shipped({
        source: {
          homepage: "https://e.com",
          repo: "https://e.com/r",
          revision: null,
        },
      }),
      /pinned source.revision/,
    ));
  it("a shipped model without weights", () =>
    bad(shipped({ weights: [] }), /at least one weight/));
  it("a weight without sha256", () => {
    const m = shipped();
    delete (m.weights[0] as Partial<Model["weights"][0]>).sha256;
    bad(m, /sha256/);
  });
  it("a weight with a malformed sha256", () => {
    const m = shipped();
    m.weights[0]!.sha256 = "nothex";
    bad(m, /sha256/);
  });
  it("a weight without a byte size", () => {
    const m = shipped();
    m.weights[0]!.bytes = 0;
    bad(m, /bytes/);
  });
  it("a non-commercial voice in a shipped model", () => {
    const m = shipped();
    m.voices[0]!.license.commercialUse = false;
    bad(m, /non-commercial voices must not ship/);
  });
  it("a non-commercial voice is fine when hidden", () => {
    const m = shipped();
    m.voices.push({
      ...structuredClone(m.voices[0]!),
      id: "v2",
      hidden: true,
      license: { id: "CC-BY-NC-4.0", commercialUse: false, attribution: null },
    });
    expect(checkRegistry(reg(m))).toEqual([]);
  });
  it("a non-commercial model that is not hidden", () =>
    bad(
      shipped({
        license: {
          id: "CC-BY-NC-4.0",
          url: "https://e.com",
          commercialUse: false,
          attribution: null,
          restrictions: null,
        },
      }),
      /non-commercial model/,
    ));
  it("null commercialUse without a per-voice license", () =>
    bad(
      shipped({
        license: {
          id: "MIT",
          url: "https://e.com",
          commercialUse: null,
          attribution: null,
          restrictions: null,
        },
      }),
      /per-voice/,
    ));
  it("CC-BY without attribution text", () =>
    bad(
      shipped({
        license: {
          id: "CC-BY-4.0",
          url: "https://e.com",
          commercialUse: true,
          attribution: null,
          restrictions: null,
        },
      }),
      /requires attribution/,
    ));
  it("OpenRAIL without its restrictions", () =>
    bad(
      shipped({
        license: {
          id: "OpenRAIL-M",
          url: "https://e.com",
          commercialUse: true,
          attribution: null,
          restrictions: null,
        },
      }),
      /restrictions/,
    ));
  it("duplicate model ids", () => {
    const errors = checkRegistry(reg(shipped(), shipped()));
    expect(errors.join("\n")).toMatch(/duplicate model id/);
  });
  it("duplicate voice ids", () => {
    const m = shipped();
    m.voices.push(structuredClone(m.voices[0]!));
    bad(m, /duplicate voice id/);
  });
  it("a voice language the model does not list", () => {
    const m = shipped();
    m.voices[0]!.languages = ["fr-FR"];
    bad(m, /languages not listed/);
  });
  it("a hidden model without a reason", () =>
    bad(shipped({ status: "hidden" }), /hiddenReason/));
  it("page slugs shared by two families", () => {
    const a = shipped();
    const b = shipped({ id: "other", family: "piper" });
    expect(checkRegistry(reg(a, b)).join("\n")).toMatch(
      /already used by family/,
    );
  });
  it("one family with two different slugs", () => {
    const a = shipped();
    const b = shipped({ id: "other", pageSlug: "different" });
    expect(checkRegistry(reg(a, b)).join("\n")).toMatch(/differs from other/);
  });
  it("a shipped voice without a sample when samples are required", () => {
    const m = shipped();
    m.voices[0]!.sample = null;
    bad(m, /no sample file/, { requireSamples: true });
    expect(checkRegistry(reg(m))).toEqual([]);
  });
  it("an unknown field", () => {
    const m = { ...shipped(), surprise: 1 } as unknown as Model;
    bad(m, /schema/);
  });
});

describe("computed counts", () => {
  it("count only shipped models and voices", () => {
    const hidden = shipped({
      id: "h",
      family: "piper",
      pageSlug: "h",
      status: "hidden",
      hiddenReason: "x",
    });
    const stable = shipped();
    stable.voices.push({
      ...structuredClone(stable.voices[0]!),
      id: "v2",
      languages: ["en-GB"],
    });
    stable.voices.push({
      ...structuredClone(stable.voices[0]!),
      id: "v3",
      languages: ["en-US", "en-GB"],
      hidden: true,
    });
    const c = computeCounts(reg(stable, hidden));
    expect(c.n_models).toBe(1);
    expect(c.n_voices).toBe(2);
    expect(c.n_languages).toBe(1); // en-US and en-GB are both "en"
    expect(c.perModel).toEqual({ "test-model": 2 });
    expect(c.perSlug).toEqual({ test: 2 });
    expect(c.perLanguage).toEqual({ en: 2 });
  });

  it("the real registry ships nothing until the spikes pass", () => {
    expect(visibleModels()).toHaveLength(0);
    expect(modelPageSlugs()).toEqual([]);
    expect(computeCounts().n_voices).toBe(0);
    expect(registry.models.length).toBeGreaterThan(0);
  });

  it("several models of one family share one page slug", () => {
    const a = shipped({ id: "k-a", family: "kitten", pageSlug: "kittentts" });
    const b = shipped({ id: "k-b", family: "kitten", pageSlug: "kittentts" });
    expect(modelPageSlugs(reg(a, b))).toEqual(["kittentts"]);
    expect(computeCounts(reg(a, b)).perSlug).toEqual({ kittentts: 2 });
  });
});
