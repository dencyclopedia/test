// Text front end for Supertonic 3: cleaning, language tags and the character indexer. Ported from
// the sample code that ships with the model (MIT licence, Supertone Inc.; see NOTICE.md). The
// behaviour is kept identical on purpose: the model was trained on this exact preprocessing.

export const SUPERTONIC_LANGS = [
  "en",
  "ko",
  "ja",
  "ar",
  "bg",
  "cs",
  "da",
  "de",
  "el",
  "es",
  "et",
  "fi",
  "fr",
  "hi",
  "hr",
  "hu",
  "id",
  "it",
  "lt",
  "lv",
  "nl",
  "pl",
  "pt",
  "ro",
  "ru",
  "sk",
  "sl",
  "sv",
  "tr",
  "uk",
  "vi",
] as const;
export type SupertonicLang = (typeof SUPERTONIC_LANGS)[number];

const EMOJI =
  /[\u{1F600}-\u{1F64F}\u{1F300}-\u{1F5FF}\u{1F680}-\u{1F6FF}\u{1F700}-\u{1F77F}\u{1F780}-\u{1F7FF}\u{1F800}-\u{1F8FF}\u{1F900}-\u{1F9FF}\u{1FA00}-\u{1FA6F}\u{1FA70}-\u{1FAFF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{1F1E6}-\u{1F1FF}]+/gu;

const REPLACEMENTS: [string, string][] = [
  ["–", "-"],
  ["‑", "-"],
  ["—", "-"],
  ["_", " "],
  ["“", '"'],
  ["”", '"'],
  ["‘", "'"],
  ["’", "'"],
  ["´", "'"],
  ["`", "'"],
  ["[", " "],
  ["]", " "],
  ["|", " "],
  ["/", " "],
  ["#", " "],
  ["→", " "],
  ["←", " "],
];

/** Clean text the way the model expects and wrap it in language tags. */
export function preprocessText(
  input: string,
  lang: SupertonicLang | null = null,
): string {
  let text = input.normalize("NFKD").replace(EMOJI, "");
  for (const [k, v] of REPLACEMENTS) text = text.replaceAll(k, v);
  text = text.replace(/[♥☆♡©\\]/g, "");
  for (const [k, v] of [
    ["@", " at "],
    ["e.g.,", "for example,"],
    ["i.e.,", "that is,"],
  ] as const)
    text = text.replaceAll(k, v);

  text = text
    .replace(/ ,/g, ",")
    .replace(/ \./g, ".")
    .replace(/ !/g, "!")
    .replace(/ \?/g, "?")
    .replace(/ ;/g, ";")
    .replace(/ :/g, ":")
    .replace(/ '/g, "'");
  while (text.includes('""')) text = text.replace(/""/g, '"');
  while (text.includes("''")) text = text.replace(/''/g, "'");
  while (text.includes("``")) text = text.replace(/``/g, "`");
  text = text.replace(/\s+/g, " ").trim();
  if (!/[.!?;:,'"')\]}…。」』】〉》›»]$/.test(text)) text += ".";

  if (lang === null) return `<na>${text}</na>`;
  if (!(SUPERTONIC_LANGS as readonly string[]).includes(lang))
    throw new Error(`Invalid language: ${lang}`);
  return `<${lang}>${text}</${lang}>`;
}

export interface EncodedText {
  ids: number[];
  /** Characters the model has no id for; they are encoded as 0. */
  unsupported: string[];
}

/** Map each UTF-16 unit to the model's character id through `indexer` (index = char code). */
export function encodeText(
  indexer: ArrayLike<number | null | undefined>,
  text: string,
): EncodedText {
  const ids: number[] = [];
  const unsupported = new Set<string>();
  for (const ch of Array.from(text)) {
    const v = indexer[ch.charCodeAt(0)];
    if (v === undefined || v === null || v === -1) {
      unsupported.add(ch);
      ids.push(0);
    } else ids.push(v);
  }
  return { ids, unsupported: [...unsupported] };
}

/** The model reads CJK in shorter pieces than other scripts. */
export const maxCharsFor = (lang: SupertonicLang): number =>
  lang === "ko" || lang === "ja" ? 120 : 300;

/** speed (0.8..1.3 in the sample UI) to the duration multiplier the model takes. */
export const durationFactor = (speed: number): number => 1 / (speed + 0.05);
