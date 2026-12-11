// Voice signature colours (docs/DESIGN.md §3.3): each model has a hue, each voice a
// deterministic shade within it. Same voice => same colour everywhere.
import { contrast, hexToRgb, oklchToRgb, rgbToHex } from "./color";

export type Theme = "dark" | "light";

/** Base OKLCH hue per model id. */
export const MODEL_HUES: Record<string, number> = {
  kokoro: 285,
  supertonic: 200,
  kitten: 30,
  phonon: 150,
  piper: 250,
  pocket: 340,
  espeak: 95,
};

/** Copy of the backgrounds in src/styles/tokens.css (a unit test keeps them in sync). */
export const THEME_BG: Record<Theme, { bg: string; raised: string }> = {
  dark: { bg: "#0a0c10", raised: "#12151c" },
  light: { bg: "#f7f6f2", raised: "#ffffff" },
};

/** Minimum contrast of a voice dot against the page and card backgrounds. */
export const MIN_DOT_CONTRAST = 3;

export interface VoiceColor {
  /** Solid colour (hex) for dots, chips and chart marks. */
  core: string;
  /** Translucent colour for glows. */
  glow: string;
}

/** FNV-1a 32-bit hash. */
export function hash32(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function hueFor(modelId: string): number {
  return MODEL_HUES[modelId] ?? hash32(modelId) % 360;
}

export function voiceColor(
  modelId: string,
  voiceId: string,
  theme: Theme,
): VoiceColor {
  const h = hash32(`${modelId}/${voiceId}`);
  // Two independent offsets in -1..1 from different bits of the hash.
  const dl = ((h & 0xffff) / 0xffff) * 2 - 1;
  const dc = (((h >>> 16) & 0xffff) / 0xffff) * 2 - 1;
  const hue = hueFor(modelId);
  const { bg, raised } = THEME_BG[theme];

  let l = theme === "dark" ? 0.74 + dl * 0.08 : 0.54 + dl * 0.06;
  const c = 0.15 + dc * 0.04;
  let rgb = oklchToRgb(l, c, hue);
  // Nudge lightness until the dot reads against both backgrounds.
  const step = theme === "dark" ? 0.01 : -0.01;
  for (
    let i = 0;
    i < 60 &&
    Math.min(contrast(rgb, bg), contrast(rgb, raised)) < MIN_DOT_CONTRAST + 0.2;
    i++
  ) {
    l += step;
    rgb = oklchToRgb(l, c, hue);
  }
  const core = rgbToHex(rgb);
  const [r, g, b] = hexToRgb(core);
  return { core, glow: `rgb(${r} ${g} ${b} / 0.35)` };
}
