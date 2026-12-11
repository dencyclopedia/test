import { Slider } from "../../components/react/Slider";
import type { Setting } from "../../core/registry-types";
import { settingTier, type ToolModel } from "../../tool/catalog";
import type { ToolState } from "../../tool/controller";
import { deviceName } from "./format";

interface Props {
  model: ToolModel;
  state: ToolState;
  gpuAvailable: boolean;
  onSetting: (key: string, value: unknown) => void;
  onReset: () => void;
  onFormat: (f: "mp3" | "wav") => void;
  onPause: (ms: number) => void;
  onCpu: (cpu: boolean) => void;
  onManage: () => void;
}

export function SettingControl({
  setting,
  value,
  onChange,
}: {
  setting: Setting;
  value: unknown;
  onChange: (v: unknown) => void;
}) {
  if (setting.type === "range") {
    const v = typeof value === "number" ? value : (setting.min ?? 0);
    return (
      <div>
        <Slider
          label={setting.label}
          min={setting.min ?? 0}
          max={setting.max ?? 1}
          step={setting.step ?? 0.1}
          value={v}
          onChange={onChange}
          format={(n) =>
            setting.key === "speed"
              ? `${n.toFixed(2).replace(/0$/, "")}×`
              : String(n)
          }
        />
        {setting.help && <p className="help">{setting.help}</p>}
      </div>
    );
  }
  if (setting.type === "toggle") {
    return (
      <label className="check">
        <input
          type="checkbox"
          checked={value === true}
          onChange={(e) => onChange(e.target.checked)}
        />
        <span>{setting.label}</span>
      </label>
    );
  }
  return (
    <label className="field">
      <span>{setting.label}</span>
      <select
        value={String(value)}
        onChange={(e) =>
          onChange(
            setting.options?.find((o) => String(o.value) === e.target.value)
              ?.value,
          )
        }
      >
        {setting.options?.map((o) => (
          <option key={String(o.value)} value={String(o.value)}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

/** "More" panel: the current model's advanced settings, then the options every model shares. */
export function MorePanel({
  model,
  state,
  gpuAvailable,
  onSetting,
  onReset,
  onFormat,
  onPause,
  onCpu,
  onManage,
}: Props) {
  const advanced = model.settings.filter((s) => settingTier(s) === "advanced");
  return (
    <div
      className="more"
      id="tool-more"
      role="region"
      aria-label="More settings"
    >
      {advanced.length > 0 && (
        <section
          className="more__section"
          aria-label={`${model.name} settings`}
        >
          <div className="more__head">
            <h3>{model.name} settings</h3>
            <button type="button" className="link-button" onClick={onReset}>
              Reset to defaults
            </button>
          </div>
          {advanced.map((s) => (
            <SettingControl
              key={s.key}
              setting={s}
              value={state.settings[s.key]}
              onChange={(v) => onSetting(s.key, v)}
            />
          ))}
        </section>
      )}
      <section className="more__section" aria-label="General">
        <div className="more__head">
          <h3>For every voice</h3>
        </div>
        <label className="field">
          <span>Download format</span>
          <select
            value={state.format}
            onChange={(e) => onFormat(e.target.value as "mp3" | "wav")}
          >
            <option value="mp3">MP3 (small)</option>
            <option value="wav">WAV (lossless)</option>
          </select>
        </label>
        <Slider
          label="Pause between sentences"
          min={0}
          max={1500}
          step={50}
          value={state.pauseMs}
          onChange={onPause}
          format={(n) => `${n} ms`}
        />
        <p className="help">
          {state.device
            ? `Using ${deviceName(state.device)}.`
            : "The device is chosen when you first speak."}
          {!gpuAvailable ? " This browser has no WebGPU." : ""}
        </p>
        <label className="check">
          <input
            type="checkbox"
            checked={state.devicePreference === "cpu"}
            onChange={(e) => onCpu(e.target.checked)}
          />
          <span>Use the processor instead of the graphics card</span>
        </label>
        <button type="button" className="btn btn-secondary" onClick={onManage}>
          Downloaded voices
        </button>
      </section>
    </div>
  );
}
