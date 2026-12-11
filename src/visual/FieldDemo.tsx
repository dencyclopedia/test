import { useEffect, useRef, useState } from "react";
import { analyserLevels } from "../core/store";
import type { ToolState } from "../tool/controller";
import { VoiceFieldView } from "./VoiceFieldView";
import type { PresetName, RendererKind } from "./logic";

type S = Pick<
  ToolState,
  "phase" | "loadedBytes" | "totalBytes" | "modelId" | "voiceId"
>;

/** Drives the field by hand: phase, download progress, a synthetic audio signal, voice. */
export default function FieldDemo() {
  const q = new URLSearchParams(location.search);
  const forced = q.get("renderer") as RendererKind | null;
  const still = q.get("still");
  const [state, setState] = useState<S>({
    phase: "idle",
    loadedBytes: 0,
    totalBytes: 100,
    modelId: "kokoro-82m",
    voiceId: "af_heart",
  });
  const [preset, setPreset] = useState<PresetName>(
    (q.get("preset") as PresetName | null) ?? "compact",
  );
  const [kind, setKind] = useState<RendererKind | null>(null);
  const timer = useRef(0);

  // A synthetic signal while "playing": a sweep that moves energy across the bands.
  useEffect(() => {
    if (state.phase !== "playing") {
      analyserLevels.level = 0;
      analyserLevels.bands.fill(0);
      return undefined;
    }
    timer.current = window.setInterval(() => {
      const t = performance.now() / 1000;
      analyserLevels.level = 0.2 + 0.15 * Math.sin(t * 5);
      for (let i = 0; i < analyserLevels.bands.length; i++)
        analyserLevels.bands[i] =
          Math.max(0, 0.5 + 0.5 * Math.sin(t * 4 - i * 0.6)) * (1 - i / 24);
    }, 33);
    return () => clearInterval(timer.current);
  }, [state.phase]);

  const set = (patch: Partial<S>) => setState((s) => ({ ...s, ...patch }));

  return (
    <div className="tool">
      <div data-testid="field-wrap">
        <VoiceFieldView
          state={state}
          preset={preset}
          onKind={setKind}
          {...(forced ? { force: forced } : {})}
          {...(still ? { stillTime: Number(still) } : {})}
        />
      </div>
      <p data-testid="field-kind">{kind ?? "loading"}</p>
      <div className="tool__actions">
        {(["idle", "downloading", "preparing", "playing", "done"] as const).map(
          (p) => (
            <button
              key={p}
              type="button"
              className="btn btn-secondary"
              aria-pressed={state.phase === p}
              onClick={() => set({ phase: p })}
            >
              {p}
            </button>
          ),
        )}
      </div>
      <label className="field">
        <span>Download progress</span>
        <input
          type="range"
          min={0}
          max={100}
          value={state.loadedBytes}
          onChange={(e) =>
            set({ phase: "downloading", loadedBytes: Number(e.target.value) })
          }
        />
      </label>
      <div className="tool__actions">
        {(["hero", "compact", "vote", "galaxy"] as const).map((p) => (
          <button
            key={p}
            type="button"
            className="btn btn-secondary"
            aria-pressed={preset === p}
            onClick={() => setPreset(p)}
          >
            {p}
          </button>
        ))}
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => set({ modelId: "supertonic-3", voiceId: "M1" })}
        >
          Change voice
        </button>
      </div>
    </div>
  );
}
