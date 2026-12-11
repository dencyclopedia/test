// Decisions and maths for the Voice Field that need no GPU, so they can be unit-tested
// (docs/DESIGN.md §5). The renderers (VoiceField.ts, field2d.ts) only draw what this says.
import type { ToolState } from "../tool/controller";

export type RendererKind = "webgl" | "2d" | "poster";

export interface FieldEnv {
  reducedMotion: boolean;
  saveData: boolean;
  webgl2: boolean;
  /** navigator.deviceMemory (GB) or null when unknown. */
  deviceMemory: number | null;
}

/**
 * Which renderer to load (§5.3, §5.4). `three` is loaded only for "webgl": WebGL2 present, at
 * least 4 GB (or unknown), no reduced motion, no data saver. Reduced motion and data saver keep the
 * still poster; no WebGL2 or a low-memory device get the small 2D canvas.
 */
export function chooseRenderer(env: FieldEnv): RendererKind {
  if (env.reducedMotion || env.saveData) return "poster";
  if (!env.webgl2) return "2d";
  if (env.deviceMemory !== null && env.deviceMemory < 4) return "2d";
  return "webgl";
}

export function detectEnv(): FieldEnv {
  const nav = navigator as Navigator & {
    deviceMemory?: number;
    connection?: { saveData?: boolean };
  };
  let webgl2: boolean;
  try {
    webgl2 = !!document.createElement("canvas").getContext("webgl2");
  } catch {
    webgl2 = false;
  }
  return {
    reducedMotion: matchMedia("(prefers-reduced-motion: reduce)").matches,
    saveData: nav.connection?.saveData === true,
    webgl2,
    deviceMemory: nav.deviceMemory ?? null,
  };
}

export type PresetName = "hero" | "compact" | "vote" | "galaxy";

export interface Preset {
  /** Points on desktop / mobile. */
  points: { desktop: number; mobile: number };
  /** Camera distance: larger shows a smaller cloud. */
  distance: number;
}

export const PRESETS: Record<PresetName, Preset> = {
  hero: { points: { desktop: 18_000, mobile: 8_000 }, distance: 4.1 },
  compact: { points: { desktop: 9_000, mobile: 5_000 }, distance: 3.9 },
  vote: { points: { desktop: 7_000, mobile: 4_000 }, distance: 3.9 },
  galaxy: { points: { desktop: 18_000, mobile: 8_000 }, distance: 5.2 },
};

/** While synthesizing the field halves its points and drops to 30 fps (§5.3). */
export function pointCount(
  preset: PresetName,
  mobile: boolean,
  synthesizing: boolean,
): number {
  const n = PRESETS[preset].points[mobile ? "mobile" : "desktop"];
  return synthesizing ? Math.floor(n / 2) : n;
}
export function frameCap(mobile: boolean, synthesizing: boolean): number {
  return mobile || synthesizing ? 30 : 60;
}
export const MAX_DPR = 1.5;
export const dprFor = (devicePixelRatio: number): number =>
  Math.min(MAX_DPR, Math.max(1, devicePixelRatio));

/** Frame-rate independent smoothing toward a target; `tau` is the time constant in seconds. */
export function smooth(
  current: number,
  target: number,
  dt: number,
  tau: number,
): number {
  if (tau <= 0) return target;
  return target + (current - target) * Math.exp(-dt / tau);
}

/** At most `perSecond` events per second (typing ripples: 10/s). */
export function rateLimiter(
  perSecond: number,
  now: () => number = () => performance.now(),
) {
  let last = -Infinity;
  const gap = 1000 / perSecond;
  return (): boolean => {
    const t = now();
    if (t - last < gap) return false;
    last = t;
    return true;
  };
}

export interface Audio3 {
  low: number;
  mid: number;
  high: number;
  level: number;
}

/** Collapse the analyser bands into the three uniforms the shader uses (low, mid, high). */
export function bandsToAudio(bands: ArrayLike<number>, level: number): Audio3 {
  const n = bands.length;
  const avg = (from: number, to: number) => {
    let s = 0;
    for (let i = from; i < to; i++) s += bands[i] ?? 0;
    return to > from ? s / (to - from) : 0;
  };
  const a = Math.max(1, Math.floor(n / 4));
  const b = Math.max(a + 1, Math.floor((n * 5) / 8));
  const clamp = (v: number) => Math.min(1, Math.max(0, v));
  return {
    low: clamp(avg(0, a) * 1.4),
    mid: clamp(avg(a, b) * 1.6),
    high: clamp(avg(b, n) * 2.2),
    level: clamp(level * 2.5),
  };
}

export interface FieldTarget {
  /** 0 = scattered, 1 = assembled. */
  cohesion: number;
  /** Audio drives the field. */
  speaking: boolean;
  /** An engine is generating: the field economises (§5.3). */
  synthesizing: boolean;
  /** Preparing or starting: a gentle pulse instead of audio. */
  waiting: boolean;
}

/** What the field should be doing for a tool state (§5.1: loading assembles, speaking reacts). */
export function fieldTarget(
  s: Pick<ToolState, "phase" | "loadedBytes" | "totalBytes">,
): FieldTarget {
  switch (s.phase) {
    case "downloading":
      return {
        cohesion:
          s.totalBytes > 0 ? Math.min(1, s.loadedBytes / s.totalBytes) : 0,
        speaking: false,
        synthesizing: false,
        waiting: false,
      };
    case "preparing":
    case "starting":
      return {
        cohesion: 1,
        speaking: false,
        synthesizing: true,
        waiting: true,
      };
    case "playing":
      return {
        cohesion: 1,
        speaking: true,
        synthesizing: true,
        waiting: false,
      };
    case "paused":
      return {
        cohesion: 1,
        speaking: false,
        synthesizing: false,
        waiting: false,
      };
    default:
      return {
        cohesion: 1,
        speaking: false,
        synthesizing: false,
        waiting: false,
      };
  }
}

/** Deterministic pseudo-random generator (mulberry32), so the cloud looks the same on every load. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Points on a sphere (Fibonacci lattice), in random order so that drawing the first half is a uniform half. */
export function spherePoints(count: number, seed = 1): Float32Array {
  const rand = rng(seed);
  const order = Array.from({ length: count }, (_, i) => i);
  for (let i = count - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [order[i], order[j]] = [order[j]!, order[i]!];
  }
  const out = new Float32Array(count * 3);
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let k = 0; k < count; k++) {
    const i = order[k]!;
    const y = 1 - ((i + 0.5) / count) * 2;
    const r = Math.sqrt(1 - y * y);
    const th = golden * i;
    out[k * 3] = Math.cos(th) * r;
    out[k * 3 + 1] = y;
    out[k * 3 + 2] = Math.sin(th) * r;
  }
  return out;
}

/** Cross-fade progress for a colour change over `durationMs`. */
export function crossfade(elapsedMs: number, durationMs = 600): number {
  const t = Math.min(1, Math.max(0, elapsedMs / durationMs));
  return t * t * (3 - 2 * t);
}

/** Parse "#rrggbb" into 0..1 components. */
export function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.replace(/./g, (c) => c + c) : h, 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

/** Shade a colour: amount > 0 mixes toward white, amount < 0 toward black (both 0..1). */
export function lighten(hex: string, amount: number): string {
  const target = amount >= 0 ? 1 : 0;
  const k = Math.abs(amount);
  const [r, g, b] = hexToRgb(hex).map((v) =>
    Math.round((v + (target - v) * k) * 255),
  );
  return `#${[r, g, b].map((v) => v!.toString(16).padStart(2, "0")).join("")}`;
}
