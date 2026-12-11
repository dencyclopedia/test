import { normalizeEn } from "./en";

export { normalizeEn } from "./en";

/**
 * Normalize text for synthesis in `language` (BCP 47 tag or base code).
 * Only English has rules so far; other languages pass through unchanged. Documented gap:
 * de, es, pt, fr, ja, zh, hi numbers, dates and abbreviations rely on the engine's own frontend.
 */
export function normalize(text: string, language = "en"): string {
  const base = language.split("-")[0]!.toLowerCase();
  return base === "en" ? normalizeEn(text) : text;
}
