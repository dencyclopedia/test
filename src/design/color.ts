// Small colour toolkit: OKLCH -> sRGB (with gamut clamp) and WCAG contrast.

export type Rgb = [number, number, number]; // 0..255

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

function linearToSrgb(c: number): number {
  return c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
}
function srgbToLinear(c: number): number {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

/** Raw linear-sRGB from OKLCH (may be outside 0..1). */
function oklchToLinear(
  l: number,
  c: number,
  hDeg: number,
): [number, number, number] {
  const h = (hDeg * Math.PI) / 180;
  const a = c * Math.cos(h);
  const b = c * Math.sin(h);
  const l_ = l + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = l - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = l - 0.0894841775 * a - 1.291485548 * b;
  const L = l_ ** 3;
  const M = m_ ** 3;
  const S = s_ ** 3;
  return [
    4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S,
    -1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S,
    -0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S,
  ];
}

const inGamut = (v: number[]) => v.every((x) => x >= -1e-6 && x <= 1 + 1e-6);

/** OKLCH to sRGB; chroma is reduced until the colour fits the sRGB gamut. */
export function oklchToRgb(l: number, c: number, h: number): Rgb {
  let chroma = c;
  let lin = oklchToLinear(l, chroma, h);
  for (let i = 0; i < 40 && !inGamut(lin); i++) {
    chroma *= 0.93;
    lin = oklchToLinear(l, chroma, h);
  }
  return lin.map((x) => Math.round(linearToSrgb(clamp01(x)) * 255)) as Rgb;
}

export function hexToRgb(hex: string): Rgb {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) throw new Error(`Bad hex colour: ${hex}`);
  const n = parseInt(m[1]!, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHex([r, g, b]: Rgb): string {
  return "#" + [r, g, b].map((x) => x.toString(16).padStart(2, "0")).join("");
}

export function luminance([r, g, b]: Rgb): number {
  return (
    0.2126 * srgbToLinear(r / 255) +
    0.7152 * srgbToLinear(g / 255) +
    0.0722 * srgbToLinear(b / 255)
  );
}

/** WCAG 2.x contrast ratio (1..21). */
export function contrast(a: Rgb | string, b: Rgb | string): number {
  const la = luminance(typeof a === "string" ? hexToRgb(a) : a);
  const lb = luminance(typeof b === "string" ? hexToRgb(b) : b);
  const [hi, lo] = la >= lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}
