// Typed accessors over registry/models.json and the computed counts used in titles and pages
// (docs/SEO.md uses n_voices, n_languages, per model and per language). Hidden models and
// hidden voices are never counted or listed: only what ships is visible to the site.
import data from "../../registry/models.json";
import type { Model, Registry, Voice } from "./registry-types";

export type { Model, Voice, Registry } from "./registry-types";

export const registry = data as unknown as Registry;

/** Primary language subtag: "en-US" -> "en". */
export const baseLanguage = (tag: string): string =>
  tag.split("-")[0]!.toLowerCase();

export function visibleModels(reg: Registry = registry): Model[] {
  return reg.models.filter((m) => m.status !== "hidden");
}

export function visibleVoices(model: Model): Voice[] {
  return model.voices.filter((v) => !v.hidden);
}

export function modelsBySlug(slug: string, reg: Registry = registry): Model[] {
  return visibleModels(reg).filter((m) => m.pageSlug === slug);
}

/** Distinct model page slugs, in registry order (one /models/<slug>/ page each). */
export function modelPageSlugs(reg: Registry = registry): string[] {
  return [
    ...new Set(
      visibleModels(reg).flatMap((m) => (m.pageSlug ? [m.pageSlug] : [])),
    ),
  ];
}

export interface Counts {
  /** Distinct voices across shipped models. */
  n_voices: number;
  /** Distinct base languages across shipped voices. */
  n_languages: number;
  n_models: number;
  /** model id -> number of shipped voices. */
  perModel: Record<string, number>;
  /** page slug -> number of shipped voices (a family with several models counts each once). */
  perSlug: Record<string, number>;
  /** base language -> number of shipped voices that speak it. */
  perLanguage: Record<string, number>;
}

export function computeCounts(reg: Registry = registry): Counts {
  const perModel: Record<string, number> = {};
  const perSlug: Record<string, number> = {};
  const perLanguage: Record<string, number> = {};
  const languages = new Set<string>();
  let n_voices = 0;
  const models = visibleModels(reg);

  for (const m of models) {
    const voices = visibleVoices(m);
    perModel[m.id] = voices.length;
    if (m.pageSlug)
      perSlug[m.pageSlug] = (perSlug[m.pageSlug] ?? 0) + voices.length;
    n_voices += voices.length;
    for (const v of voices) {
      for (const l of new Set(v.languages.map(baseLanguage))) {
        languages.add(l);
        perLanguage[l] = (perLanguage[l] ?? 0) + 1;
      }
    }
  }
  return {
    n_voices,
    n_languages: languages.size,
    n_models: models.length,
    perModel,
    perSlug,
    perLanguage,
  };
}
