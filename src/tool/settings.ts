// Settings are rendered from the registry and remembered per model (docs/DESIGN.md §7.4).
import type { KeyValueStore } from "../core/device";
import type { Setting } from "../core/registry-types";

export type SettingValues = Record<string, unknown>;

export function defaultsFor(settings: Setting[]): SettingValues {
  const out: SettingValues = {};
  for (const s of settings) {
    if (s.default !== undefined) out[s.key] = s.default;
    else if (s.type === "range" && s.min !== undefined) out[s.key] = s.min;
    else if (s.type === "toggle") out[s.key] = false;
    else if (s.type === "select" && s.options?.[0])
      out[s.key] = s.options[0].value;
  }
  return out;
}

/** Drop unknown keys, clamp ranges, fall back to defaults for anything invalid. */
export function sanitize(
  settings: Setting[],
  raw: SettingValues,
): SettingValues {
  const out = defaultsFor(settings);
  for (const s of settings) {
    const v = raw[s.key];
    if (v === undefined) continue;
    if (s.type === "range" && typeof v === "number" && Number.isFinite(v)) {
      out[s.key] = Math.min(s.max ?? v, Math.max(s.min ?? v, v));
    } else if (s.type === "toggle" && typeof v === "boolean") out[s.key] = v;
    else if (s.type === "select" && s.options?.some((o) => o.value === v))
      out[s.key] = v;
  }
  return out;
}

const key = (modelId: string) => `settings:${modelId}`;

export function loadSettings(
  kv: KeyValueStore | null,
  modelId: string,
  settings: Setting[],
): SettingValues {
  let raw: SettingValues = {};
  try {
    const text = kv?.getItem(key(modelId));
    if (text) raw = JSON.parse(text) as SettingValues;
  } catch {
    /* corrupt or blocked: use defaults */
  }
  return sanitize(settings, raw && typeof raw === "object" ? raw : {});
}

export function saveSettings(
  kv: KeyValueStore | null,
  modelId: string,
  values: SettingValues,
): void {
  try {
    kv?.setItem(key(modelId), JSON.stringify(values));
  } catch {
    /* storage blocked: settings last for this visit only */
  }
}

export interface SwitchResult {
  values: SettingValues;
  /** Labels of settings the visitor had changed that the new model does not have. */
  dropped: string[];
}

/**
 * Switch to another model: restore its remembered settings, carry speed over when both have it
 * (clamped to the new range), and report changed settings that do not exist any more.
 */
export function switchSettings(
  from: { settings: Setting[]; values: SettingValues },
  to: { settings: Setting[]; saved: SettingValues },
): SwitchResult {
  const values = { ...to.saved };
  const fromSpeed = from.settings.find((s) => s.key === "speed");
  const toSpeed = to.settings.find((s) => s.key === "speed");
  if (fromSpeed && toSpeed && typeof from.values["speed"] === "number") {
    values["speed"] = Math.min(
      toSpeed.max ?? Infinity,
      Math.max(toSpeed.min ?? -Infinity, from.values["speed"]),
    );
  }
  const dropped = from.settings
    .filter(
      (s) =>
        s.key !== "speed" &&
        !to.settings.some((t) => t.key === s.key) &&
        from.values[s.key] !== undefined &&
        from.values[s.key] !== defaultsFor([s])[s.key],
    )
    .map((s) => s.label);
  return { values, dropped };
}

export function resetSettings(settings: Setting[]): SettingValues {
  return defaultsFor(settings);
}
