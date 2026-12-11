import { useEffect, useMemo, useState } from "react";
import { voiceColor, type Theme } from "../../design/voiceColor";
import { Sheet } from "../../components/react/Sheet";
import {
  formatBytes,
  type ToolModel,
  type ToolVoice,
} from "../../tool/catalog";
import { languageName } from "./format";

/** Download sizes up to this count as "small" for the filter chip. */
const SMALL_BYTES = 60_000_000;

interface Props {
  open: boolean;
  onClose: () => void;
  catalog: ToolModel[];
  downloaded: Set<string>;
  recent: string[];
  currentModelId: string;
  currentVoiceId: string;
  /** Page language, e.g. "en" (docs/DESIGN.md §7.2: English on /, German on /de/ …). */
  language: string;
  presetModelId?: string | undefined;
  onSelect: (modelId: string, voiceId: string) => void;
}

const theme = (): Theme =>
  document.documentElement.dataset["theme"] === "light" ? "light" : "dark";
const base = (tag: string) => tag.split("-")[0]!.toLowerCase();

export function Dot({
  modelId,
  voiceId,
}: {
  modelId: string;
  voiceId: string;
}) {
  return (
    <span
      className="voice-dot"
      aria-hidden="true"
      style={{ background: voiceColor(modelId, voiceId, theme()).core }}
    />
  );
}

export function VoicePicker({
  open,
  onClose,
  catalog,
  downloaded,
  recent,
  currentModelId,
  currentVoiceId,
  language,
  presetModelId,
  onSelect,
}: Props) {
  const [query, setQuery] = useState("");
  const [lang, setLang] = useState(language);
  const [tab, setTab] = useState<string>(presetModelId ?? "all");
  const [commercial, setCommercial] = useState(false);
  const [small, setSmall] = useState(false);
  const [playing, setPlaying] = useState<string | null>(null);

  // A fresh search each time the picker opens.
  useEffect(() => {
    if (open) setQuery("");
  }, [open]);

  const languages = useMemo(
    () => [...new Set(catalog.flatMap((m) => m.languages.map(base)))].sort(),
    [catalog],
  );

  const matches = (m: ToolModel, v: ToolVoice): boolean => {
    if (lang !== "all" && !v.languages.some((l) => base(l) === lang))
      return false;
    if (commercial && !v.commercialUse) return false;
    if (
      small &&
      !(m.bytes > 0 && m.bytes <= SMALL_BYTES) &&
      !downloaded.has(m.id)
    )
      return false;
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return [
      v.name,
      m.name,
      v.accent ?? "",
      v.gender,
      ...v.languages.map(languageName),
    ].some((t) => t.toLowerCase().includes(q));
  };

  const groups = catalog
    .map((m) => ({ model: m, voices: m.voices.filter((v) => matches(m, v)) }))
    .filter((g) => g.voices.length > 0);
  const tabs = groups.map((g) => g.model);
  const shown =
    tab === "all" ? groups : groups.filter((g) => g.model.id === tab);

  const recentItems = recent
    .map((r) => {
      const [mid, vid] = r.split(":");
      const m = catalog.find((x) => x.id === mid);
      const v = m?.voices.find((x) => x.id === vid);
      return m && v && matches(m, v) ? { m, v } : null;
    })
    .filter((x): x is { m: ToolModel; v: ToolVoice } => x !== null);

  const pick = (m: ToolModel, v: ToolVoice) => {
    onSelect(m.id, v.id);
    onClose();
  };

  const preview = (key: string, url: string) => {
    const a = new Audio(url);
    setPlaying(key);
    a.addEventListener("ended", () => setPlaying(null));
    void a.play().catch(() => setPlaying(null));
  };

  const row = (m: ToolModel, v: ToolVoice, keyPrefix: string) => {
    const key = `${keyPrefix}${m.id}:${v.id}`;
    const current = m.id === currentModelId && v.id === currentVoiceId;
    return (
      <li key={key} className="voice-row">
        <button
          type="button"
          className="voice-row__main"
          aria-pressed={current}
          onClick={() => pick(m, v)}
        >
          <Dot modelId={m.id} voiceId={v.id} />
          <span className="voice-row__name">{v.name}</span>
          <span className="voice-row__meta">
            {[v.accent, v.gender].filter(Boolean).join(" · ")}
            {v.commercialUse ? " · Commercial use OK" : ""}
          </span>
        </button>
        {v.sample && (
          <button
            type="button"
            className="btn btn-ghost voice-row__preview"
            aria-label={`Preview ${v.name}`}
            onClick={() => preview(key, v.sample!)}
          >
            {playing === key ? "…" : "▶"}
          </button>
        )}
      </li>
    );
  };

  return (
    <Sheet open={open} onClose={onClose} title="Choose a voice" side="right">
      <div className="picker">
        <div className="picker__controls">
          <label className="field">
            <span>Search voices</span>
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Name, model, language, accent"
            />
          </label>
          <label className="field">
            <span>Language</span>
            <select value={lang} onChange={(e) => setLang(e.target.value)}>
              <option value="all">All languages</option>
              {languages.map((l) => (
                <option key={l} value={l}>
                  {languageName(l)}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="picker__tabs" role="group" aria-label="Model">
          <button
            type="button"
            className="chip"
            aria-pressed={tab === "all"}
            onClick={() => setTab("all")}
          >
            All
          </button>
          {tabs.map((m) => (
            <button
              key={m.id}
              type="button"
              className="chip"
              aria-pressed={tab === m.id}
              onClick={() => setTab(m.id)}
            >
              {m.name}
            </button>
          ))}
        </div>

        <div className="picker__chips" role="group" aria-label="Filters">
          <button
            type="button"
            className="chip"
            aria-pressed={commercial}
            onClick={() => setCommercial((c) => !c)}
          >
            Commercial use OK
          </button>
          <button
            type="button"
            className="chip"
            aria-pressed={small}
            onClick={() => setSmall((c) => !c)}
          >
            Small download
          </button>
        </div>

        {recentItems.length > 0 && !query && tab === "all" && (
          <section aria-label="Recently used">
            <h3 className="picker__group">Recently used</h3>
            <ul className="voice-list">
              {recentItems.map(({ m, v }) => row(m, v, "recent:"))}
            </ul>
          </section>
        )}

        {shown.length === 0 && (
          <p className="picker__empty">
            No voice matches. Try another language or clear the filters.
          </p>
        )}

        {shown.map(({ model, voices }) => (
          <section key={model.id} aria-label={model.name}>
            <h3 className="picker__group">
              <span>{model.name}</span>
              <span className="picker__group-meta">
                {model.bytes > 0 ? formatBytes(model.bytes) : ""}
                {downloaded.has(model.id) ? " · Downloaded ✓" : ""}
              </span>
            </h3>
            <ul className="voice-list">
              {voices.map((v) => row(model, v, ""))}
            </ul>
          </section>
        ))}
      </div>
    </Sheet>
  );
}
