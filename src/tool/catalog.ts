// What the tool offers: models and voices as the UI sees them. Production builds read the registry
// (visible models only); dev pages and tests add the fake engine.
import { registry, visibleModels, visibleVoices } from "../core/registry";
import type { Setting } from "../core/registry-types";
import { FAKE_MODEL } from "../engines/fake";

export interface ToolVoice {
  id: string;
  name: string;
  languages: string[];
  accent: string | null;
  gender: string;
  commercialUse: boolean;
  /** Pre-rendered sample URL (plays without downloading the model). */
  sample: string | null;
}

export interface ToolModel {
  id: string;
  name: string;
  /** Download size of the weights in bytes (0 = unknown). */
  bytes: number;
  /** Pinned upstream revision (changes invalidate remembered GPU failures). */
  revision: string;
  /** Weight URLs, used to find out whether the model is cached. */
  weightUrls: string[];
  settings: Setting[];
  voices: ToolVoice[];
  languages: string[];
  /** The fake engine: dev pages and tests only. */
  fake: boolean;
  /** Sample rate hint for exports when the engine does not say (never used for decoding). */
  commercialUse: boolean;
}

export function settingTier(s: Setting): "main" | "advanced" {
  return s.tier ?? (s.key === "speed" ? "main" : "advanced");
}

export function catalogFromRegistry(reg = registry): ToolModel[] {
  return visibleModels(reg).map((m) => {
    const voices = visibleVoices(m).map<ToolVoice>((v) => ({
      id: v.id,
      name: v.name,
      languages: v.languages,
      accent: v.accent,
      gender: v.gender,
      commercialUse: v.license.commercialUse,
      sample: v.sample,
    }));
    return {
      id: m.id,
      name: m.name,
      revision:
        m.source.weightsRepo?.revision ?? m.source.revision ?? "unpinned",
      bytes: m.weights.reduce((n, w) => n + w.bytes, 0),
      weightUrls: m.weights.map((w) => w.url),
      settings: m.settings,
      voices,
      languages: [...new Set(voices.flatMap((v) => v.languages))],
      fake: false,
      commercialUse: m.license.commercialUse === true,
    };
  });
}

/** The fake engine as a catalogue entry. `bytes` is what its simulated download reports. */
export function fakeModel(bytes = 40_000_000): ToolModel {
  return {
    id: FAKE_MODEL.id,
    name: FAKE_MODEL.name,
    revision: "fake",
    bytes,
    weightUrls: [],
    settings: FAKE_MODEL.settings.map((s) => ({ ...s })),
    voices: FAKE_MODEL.voices.map((v) => ({
      id: v.id,
      name: v.name,
      languages: ["en-US"],
      accent: "American",
      gender: v.gender,
      commercialUse: true,
      sample: null,
    })),
    languages: ["en-US"],
    fake: true,
    commercialUse: true,
  };
}

/** Another model with the same language and a smaller download, for the "slow here" hint. */
export function smallerAlternative(
  catalog: ToolModel[],
  current: ToolModel,
): ToolModel | null {
  const lang = current.languages[0]?.split("-")[0];
  const smaller = catalog
    .filter(
      (m) =>
        m.id !== current.id &&
        !m.fake &&
        m.bytes > 0 &&
        m.bytes < current.bytes &&
        m.languages.some((l) => l.split("-")[0] === lang),
    )
    .sort((a, b) => a.bytes - b.bytes);
  return smaller[0] ?? null;
}

export const formatBytes = (n: number): string =>
  n >= 1e9
    ? `${(n / 1e9).toFixed(1)} GB`
    : n >= 1e6
      ? `${Math.round(n / 1e6)} MB`
      : `${Math.max(1, Math.round(n / 1e3))} KB`;
