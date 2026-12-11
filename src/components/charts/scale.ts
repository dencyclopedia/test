// Tiny scale helpers for the SVG charts (no d3 needed at this size).

/** Map a value from [d0, d1] to [r0, r1]. A zero-width domain maps to the range start. */
export function linear(domain: [number, number], range: [number, number]) {
  const [d0, d1] = domain;
  const [r0, r1] = range;
  return (v: number) =>
    d1 === d0 ? r0 : r0 + ((v - d0) / (d1 - d0)) * (r1 - r0);
}

/** "Nice" tick values covering [min, max], about `count` of them. */
export function ticks(min: number, max: number, count = 5): number[] {
  if (max <= min) return [min];
  const raw = (max - min) / Math.max(1, count);
  const pow = Math.pow(10, Math.floor(Math.log10(raw)));
  const frac = raw / pow;
  const step = (frac >= 5 ? 10 : frac >= 2 ? 5 : frac >= 1 ? 2 : 1) * pow;
  const out: number[] = [];
  for (
    let v = Math.ceil(min / step) * step;
    v <= max + step * 1e-9;
    v += step
  ) {
    out.push(Math.round(v / step) * step);
  }
  return out;
}

/** Default number formatting: at most 2 decimals, no trailing zeros. */
export function fmt(v: number): string {
  return String(Math.round(v * 100) / 100);
}
