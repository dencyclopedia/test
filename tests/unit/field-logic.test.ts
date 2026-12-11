import { describe, expect, it } from "vitest";
import {
  bandsToAudio,
  chooseRenderer,
  crossfade,
  dprFor,
  fieldTarget,
  frameCap,
  hexToRgb,
  lighten,
  pointCount,
  rateLimiter,
  smooth,
  spherePoints,
} from "../../src/visual/logic";

const env = {
  reducedMotion: false,
  saveData: false,
  webgl2: true,
  deviceMemory: 8,
};

describe("renderer choice (DESIGN §5.3, §5.4)", () => {
  it("WebGL when everything allows it, including unknown memory", () => {
    expect(chooseRenderer(env)).toBe("webgl");
    expect(chooseRenderer({ ...env, deviceMemory: null })).toBe("webgl");
    expect(chooseRenderer({ ...env, deviceMemory: 4 })).toBe("webgl");
  });
  it("reduced motion and data saver keep the poster, whatever else is true", () => {
    expect(chooseRenderer({ ...env, reducedMotion: true })).toBe("poster");
    expect(chooseRenderer({ ...env, saveData: true })).toBe("poster");
    expect(chooseRenderer({ ...env, reducedMotion: true, webgl2: false })).toBe(
      "poster",
    );
  });
  it("no WebGL2 or under 4 GB gets the 2D canvas", () => {
    expect(chooseRenderer({ ...env, webgl2: false })).toBe("2d");
    expect(chooseRenderer({ ...env, deviceMemory: 2 })).toBe("2d");
  });
});

describe("performance rules", () => {
  it("point counts: 18k/8k hero, half while synthesizing", () => {
    expect(pointCount("hero", false, false)).toBe(18_000);
    expect(pointCount("hero", true, false)).toBe(8_000);
    expect(pointCount("hero", false, true)).toBe(9_000);
  });
  it("60 fps on desktop, 30 on mobile or while synthesizing", () => {
    expect(frameCap(false, false)).toBe(60);
    expect(frameCap(true, false)).toBe(30);
    expect(frameCap(false, true)).toBe(30);
  });
  it("DPR is capped at 1.5 and floored at 1", () => {
    expect(dprFor(3)).toBe(1.5);
    expect(dprFor(2)).toBe(1.5);
    expect(dprFor(1.25)).toBe(1.25);
    expect(dprFor(0.5)).toBe(1);
  });
  it("typing ripples are limited to 10 per second", () => {
    let t = 0;
    const ok = rateLimiter(10, () => t);
    const results: boolean[] = [];
    for (t = 0; t < 1000; t += 20) results.push(ok());
    expect(results.filter(Boolean).length).toBe(10);
  });
});

describe("tool state to field target", () => {
  const base = { loadedBytes: 0, totalBytes: 0 };
  it("download progress is cohesion", () => {
    expect(
      fieldTarget({
        ...base,
        phase: "downloading",
        loadedBytes: 25,
        totalBytes: 100,
      }).cohesion,
    ).toBe(0.25);
    expect(fieldTarget({ ...base, phase: "downloading" }).cohesion).toBe(0);
    expect(
      fieldTarget({
        ...base,
        phase: "downloading",
        loadedBytes: 200,
        totalBytes: 100,
      }).cohesion,
    ).toBe(1);
  });
  it("preparing waits, playing speaks, others settle", () => {
    expect(fieldTarget({ ...base, phase: "preparing" })).toMatchObject({
      cohesion: 1,
      waiting: true,
      synthesizing: true,
      speaking: false,
    });
    expect(fieldTarget({ ...base, phase: "playing" })).toMatchObject({
      speaking: true,
      synthesizing: true,
    });
    expect(fieldTarget({ ...base, phase: "done" })).toMatchObject({
      speaking: false,
      synthesizing: false,
      cohesion: 1,
    });
    expect(fieldTarget({ ...base, phase: "idle" }).cohesion).toBe(1);
  });
});

describe("maths", () => {
  it("smooth moves toward the target at a frame-rate independent pace", () => {
    const a = smooth(smooth(0, 1, 0.016, 0.25), 1, 0.016, 0.25);
    const b = smooth(0, 1, 0.032, 0.25);
    expect(a).toBeCloseTo(b, 6);
    expect(smooth(0, 1, 100, 0.25)).toBeCloseTo(1, 6);
    expect(smooth(0.3, 1, 1, 0)).toBe(1);
  });
  it("bands collapse into low, mid, high in 0..1", () => {
    const a = bandsToAudio(new Float32Array(16).fill(1), 1);
    expect(Object.values(a).every((v) => v >= 0 && v <= 1)).toBe(true);
    const lowOnly = bandsToAudio(
      Float32Array.from({ length: 16 }, (_, i) => (i < 4 ? 0.5 : 0)),
      0,
    );
    expect(lowOnly.low).toBeGreaterThan(0.5);
    expect(lowOnly.mid).toBe(0);
    expect(lowOnly.high).toBe(0);
  });
  it("sphere points are unit length, deterministic and a half is still spread over the whole sphere", () => {
    const p = spherePoints(2000, 3);
    expect(spherePoints(2000, 3)).toEqual(p);
    for (let i = 0; i < 2000; i += 97)
      expect(Math.hypot(p[i * 3]!, p[i * 3 + 1]!, p[i * 3 + 2]!)).toBeCloseTo(
        1,
        5,
      );
    let top = 0;
    for (let i = 0; i < 1000; i++) if (p[i * 3 + 1]! > 0.5) top++;
    expect(top / 1000).toBeGreaterThan(0.2); // about a quarter of a sphere's area is above y = 0.5
    expect(top / 1000).toBeLessThan(0.3);
  });
  it("crossfade is a smooth 0..1 over 600 ms", () => {
    expect(crossfade(0)).toBe(0);
    expect(crossfade(300)).toBeCloseTo(0.5, 5);
    expect(crossfade(600)).toBe(1);
    expect(crossfade(5000)).toBe(1);
  });
  it("colour helpers", () => {
    expect(hexToRgb("#ff8000")).toEqual([1, 128 / 255, 0]);
    expect(hexToRgb("#fff")).toEqual([1, 1, 1]);
    expect(lighten("#000000", 0.5)).toBe("#808080");
    expect(lighten("#ffffff", -0.5)).toBe("#808080");
  });
});
