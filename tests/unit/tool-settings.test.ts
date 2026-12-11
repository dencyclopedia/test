import { describe, expect, it } from "vitest";
import type { KeyValueStore } from "../../src/core/device";
import type { Setting } from "../../src/core/registry-types";
import {
  catalogFromRegistry,
  fakeModel,
  settingTier,
} from "../../src/tool/catalog";
import {
  defaultsFor,
  loadSettings,
  resetSettings,
  sanitize,
  saveSettings,
  switchSettings,
} from "../../src/tool/settings";

const speed = (min: number, max: number): Setting => ({
  key: "speed",
  label: "Speed",
  type: "range",
  min,
  max,
  step: 0.1,
  default: 1,
});
const pitch: Setting = {
  key: "pitch",
  label: "Pitch",
  type: "range",
  min: -5,
  max: 5,
  step: 1,
  default: 0,
};
const mode: Setting = {
  key: "mode",
  label: "Mode",
  type: "select",
  options: [
    { value: "a", label: "A" },
    { value: "b", label: "B" },
  ],
  default: "a",
};
const flag: Setting = { key: "flag", label: "Flag", type: "toggle" };

const memory = (): KeyValueStore => {
  const m = new Map<string, string>();
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => void m.set(k, v),
    removeItem: (k) => void m.delete(k),
  };
};

describe("settings", () => {
  it("builds defaults for every setting type", () => {
    expect(defaultsFor([speed(0.5, 2), pitch, mode, flag])).toEqual({
      speed: 1,
      pitch: 0,
      mode: "a",
      flag: false,
    });
  });
  it("sanitize clamps ranges, rejects bad values and drops unknown keys", () => {
    expect(
      sanitize([speed(0.5, 2), mode], { speed: 9, mode: "zzz", ghost: 1 }),
    ).toEqual({ speed: 2, mode: "a" });
    expect(sanitize([speed(0.5, 2)], { speed: Number.NaN })).toEqual({
      speed: 1,
    });
  });
  it("remembers settings per model and survives corrupt or blocked storage", () => {
    const kv = memory();
    saveSettings(kv, "m1", { speed: 1.5 });
    expect(loadSettings(kv, "m1", [speed(0.5, 2)])).toEqual({ speed: 1.5 });
    expect(loadSettings(kv, "m2", [speed(0.5, 2)])).toEqual({ speed: 1 });
    kv.setItem("settings:m3", "{not json");
    expect(loadSettings(kv, "m3", [speed(0.5, 2)])).toEqual({ speed: 1 });
    expect(loadSettings(null, "m1", [speed(0.5, 2)])).toEqual({ speed: 1 });
    expect(() => saveSettings(null, "m1", {})).not.toThrow();
  });
  it("carries speed over (clamped) and reports changed settings the new model lacks", () => {
    const from = {
      settings: [speed(0.5, 2), pitch],
      values: { speed: 1.8, pitch: 3 },
    };
    const r = switchSettings(from, {
      settings: [speed(0.7, 1.5)],
      saved: { speed: 1 },
    });
    expect(r.values).toEqual({ speed: 1.5 });
    expect(r.dropped).toEqual(["Pitch"]);
  });
  it("does not report settings left at their default, and does not carry other settings", () => {
    const from = {
      settings: [speed(0.5, 2), pitch],
      values: { speed: 1, pitch: 0 },
    };
    expect(
      switchSettings(from, { settings: [speed(0.5, 2)], saved: { speed: 1 } })
        .dropped,
    ).toEqual([]);
    const r = switchSettings(
      { settings: [pitch], values: { pitch: 4 } },
      { settings: [pitch], saved: { pitch: 1 } },
    );
    expect(r.values).toEqual({ pitch: 1 });
  });
  it("resets to defaults", () =>
    expect(resetSettings([speed(0.5, 2), pitch])).toEqual({
      speed: 1,
      pitch: 0,
    }));
  it("tiers: speed is main, the rest advanced unless the registry says otherwise", () => {
    expect(settingTier(speed(0.5, 2))).toBe("main");
    expect(settingTier(pitch)).toBe("advanced");
    expect(settingTier({ ...pitch, tier: "main" })).toBe("main");
  });
});

describe("catalog", () => {
  it("shows no hidden registry models, and the fake model has settings and voices", () => {
    expect(catalogFromRegistry()).toEqual([]);
    const f = fakeModel();
    expect(f.fake).toBe(true);
    expect(f.voices.length).toBeGreaterThan(1);
    expect(f.settings.map((s) => s.key)).toEqual(["speed"]);
  });
});
