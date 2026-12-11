// Registry validation (docs/BUILD.md step 5, PLAN.md §5.3). Used by scripts/check-registry.ts,
// by the build (prebuild) and by CI; tests call checkRegistry() with deliberately broken data.
import { readFileSync } from "node:fs";
import Ajv2020 from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
import type { Model, Registry } from "../../src/core/registry-types.ts";

const schema = JSON.parse(
  readFileSync(new URL("../../registry/schema.json", import.meta.url), "utf8"),
);

const ajv = new Ajv2020({ allErrors: true, strict: false });
addFormats.default(ajv);
const validateSchema = ajv.compile(schema);

export interface CheckOptions {
  /** Every shipped voice must have a sample (enforced from step 12 on). */
  requireSamples?: boolean;
}

const COMMIT = /^[0-9a-f]{40}$/;
const needsAttribution = (id: string) =>
  /^CC-BY(-\d|$)/i.test(id) || /^CC-BY-[0-9.]+$/i.test(id);

/** Returns a list of human-readable errors; empty means the registry is valid. */
export function checkRegistry(
  data: unknown,
  opts: CheckOptions = {},
): string[] {
  if (!validateSchema(data)) {
    return (validateSchema.errors ?? []).map(
      (e) => `schema: ${e.instancePath || "/"} ${e.message ?? "invalid"}`,
    );
  }
  const reg = data as Registry;
  const errors: string[] = [];
  const err = (m: string) => errors.push(m);

  const ids = new Set<string>();
  const slugByFamily = new Map<string, string | null>();
  const familyBySlug = new Map<string, string>();

  for (const m of reg.models) {
    const at = `model ${m.id}`;
    if (ids.has(m.id)) err(`${at}: duplicate model id`);
    ids.add(m.id);

    // One page slug per family, and no slug shared by two families.
    if (
      slugByFamily.has(m.family) &&
      slugByFamily.get(m.family) !== m.pageSlug
    ) {
      err(
        `${at}: pageSlug "${m.pageSlug}" differs from other ${m.family} models ("${slugByFamily.get(m.family)}")`,
      );
    }
    slugByFamily.set(m.family, m.pageSlug);
    if (m.pageSlug) {
      const other = familyBySlug.get(m.pageSlug);
      if (other && other !== m.family)
        err(`${at}: pageSlug "${m.pageSlug}" already used by family ${other}`);
      familyBySlug.set(m.pageSlug, m.family);
    }

    // Revisions are always full commit hashes when present.
    if (m.source.revision !== null && !COMMIT.test(m.source.revision)) {
      err(
        `${at}: source.revision must be a full 40-character commit hash, got "${m.source.revision}"`,
      );
    }
    const wr = m.source.weightsRepo?.revision;
    if (wr !== undefined && wr !== null && !COMMIT.test(wr)) {
      err(
        `${at}: source.weightsRepo.revision must be a full commit hash, got "${wr}"`,
      );
    }

    // Licenses must be complete and consistent.
    checkLicenseRules(m, at, err);

    // Voices.
    const voiceIds = new Set<string>();
    for (const v of m.voices) {
      const vat = `${at} voice ${v.id}`;
      if (voiceIds.has(v.id)) err(`${vat}: duplicate voice id`);
      voiceIds.add(v.id);
      const unknownLang = v.languages.filter((l) => !m.languages.includes(l));
      if (unknownLang.length)
        err(
          `${vat}: languages not listed on the model: ${unknownLang.join(", ")}`,
        );
      if (needsAttribution(v.license.id) && !v.license.attribution)
        err(`${vat}: ${v.license.id} requires attribution text`);
    }

    if (m.status === "hidden") {
      if (!m.hiddenReason)
        err(`${at}: hidden models must say why in hiddenReason`);
      continue; // Hidden models are not shipped: weights, revision, samples are not required yet.
    }

    // From here on: the model ships.
    if (m.source.revision === null)
      err(`${at}: shipped models need a pinned source.revision`);
    if (m.source.weightsRepo && m.source.weightsRepo.revision === null)
      err(`${at}: shipped models need source.weightsRepo.revision`);
    if (m.weights.length === 0)
      err(`${at}: shipped models need at least one weight file`);
    for (const w of m.weights) {
      if (!w.url.startsWith("https://"))
        err(`${at} weight ${w.file}: url must be https`);
    }
    if (m.sampleRate === null) err(`${at}: shipped models need sampleRate`);
    if (m.voices.filter((v) => !v.hidden).length === 0)
      err(`${at}: shipped models need at least one voice`);
    if (m.license.commercialUse === false)
      err(
        `${at}: a non-commercial model cannot be shipped (set status "hidden")`,
      );
    for (const v of m.voices) {
      if (v.hidden) continue;
      const vat = `${at} voice ${v.id}`;
      if (!v.license.commercialUse)
        err(
          `${vat}: non-commercial voices must not ship (set hidden: true or remove it)`,
        );
      if (opts.requireSamples && !v.sample) err(`${vat}: no sample file`);
    }
  }
  return errors;
}

function checkLicenseRules(m: Model, at: string, err: (m: string) => void) {
  const l = m.license;
  if (l.commercialUse === null && l.id !== "per-voice") {
    err(
      `${at}: license.commercialUse may be null only when license.id is "per-voice"`,
    );
  }
  if (
    l.id === "per-voice" &&
    m.status !== "hidden" &&
    m.voices.some((v) => !v.hidden && !v.license.commercialUse)
  ) {
    err(
      `${at}: per-voice license model lists a shipped voice that is not commercially usable`,
    );
  }
  if (needsAttribution(l.id) && !l.attribution)
    err(`${at}: ${l.id} requires attribution text`);
  if (/openrail/i.test(l.id) && !l.restrictions)
    err(`${at}: ${l.id} requires its use restrictions in license.restrictions`);
}
