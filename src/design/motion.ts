// Motion tokens (docs/DESIGN.md §4.1). Durations are in seconds (Motion library units).
export const ease = {
  out: [0.16, 1, 0.3, 1], // entrances
  inOut: [0.65, 0, 0.35, 1], // morphs
} as const;

export const dur = {
  micro: 0.12,
  short: 0.24,
  medium: 0.48,
  long: 0.9,
} as const;

export const spring = {
  snappy: { type: "spring", stiffness: 520, damping: 34 },
  soft: { type: "spring", stiffness: 180, damping: 24 },
} as const;

/** Entrance: fade + 12 px rise, staggered 40 ms, once per element (§4.2). */
export const entrance = { y: 12, duration: dur.medium, stagger: 0.04 } as const;

export function prefersReducedMotion(): boolean {
  return (
    typeof matchMedia === "function" &&
    matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}
