import { useCallback, useEffect, useRef, useState } from "react";
import { ToastProvider, useToast } from "../../components/react/Toast";
import { Sheet } from "../../components/react/Sheet";
import { useStore } from "../../core/store-react";
import { createBrowserController, readUrlParams } from "../../tool/browser";
import {
  fakeModel,
  formatBytes,
  settingTier,
  type ToolModel,
} from "../../tool/catalog";
import { isBusy } from "../../tool/controller";
import { TOOL_TEXT_LIMIT } from "../../site.config";
import {
  LevelMeter,
  VoiceFieldView,
  type FieldHandle,
} from "../../visual/VoiceFieldView";
import type { RendererKind } from "../../visual/logic";
import { HighlightOverlay } from "./HighlightOverlay";
import { MorePanel, SettingControl } from "./MorePanel";
import { Manager } from "./Manager";
import { Dot, VoicePicker } from "./VoicePicker";
import {
  deviceName,
  errorText,
  eta,
  languageName,
  liveText,
  speakLabel,
  statusText,
} from "./format";

export interface ToolProps {
  models: ToolModel[];
  /** Add the fake engine (dev pages and tests only). */
  allowFake?: boolean;
  /** Page language, e.g. "en". */
  language?: string;
  /** Open the voice picker on this model's tab (model pages). */
  presetModelId?: string;
}

export default function Tool(props: ToolProps) {
  return (
    <ToastProvider>
      <ToolInner {...props} />
    </ToastProvider>
  );
}

const fmt = (n: number) => {
  const m = Math.floor(n / 60);
  const s = Math.floor(n % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
};

function ToolInner({
  models,
  allowFake = false,
  language = "en",
  presetModelId,
}: ToolProps) {
  const toast = useToast();
  const [controller] = useState(() => {
    const params = readUrlParams(location.search, allowFake);
    const catalog = allowFake
      ? [...models, fakeModel(params.fake.modelBytes)]
      : models;
    return createBrowserController({
      catalog,
      fake: params.fake,
      voice: params.voice,
      text: params.text,
    });
  });
  const s = useStore(controller.store, (x) => x);
  const model = controller.model;
  const catalog = controller.catalog;
  const voice =
    model.voices.find((v) => v.id === s.voiceId) ?? model.voices[0]!;

  const [picker, setPicker] = useState(false);
  const [more, setMore] = useState(false);
  const [manager, setManager] = useState(false);
  const [shortcuts, setShortcuts] = useState(false);
  const [downloaded, setDownloaded] = useState<Set<string>>(new Set());
  const [gpu, setGpu] = useState(true);
  const area = useRef<HTMLTextAreaElement>(null);
  const fieldRef = useRef<FieldHandle>(null);
  const [fieldKind, setFieldKind] = useState<RendererKind | "loading">(
    "loading",
  );
  const forceRenderer = allowFake
    ? (new URLSearchParams(location.search).get(
        "renderer",
      ) as RendererKind | null)
    : null;

  const refreshDownloaded = useCallback(async () => {
    setDownloaded(
      new Set((await controller.listDownloaded()).map((d) => d.modelId)),
    );
  }, [controller]);

  useEffect(() => {
    void controller.init();
    void refreshDownloaded();
    setGpu(Boolean((navigator as { gpu?: unknown }).gpu));
    const on = () => controller.setOnline(true);
    const off = () => controller.setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
      controller.dispose();
    };
  }, [controller, refreshDownloaded]);

  useEffect(() => {
    void refreshDownloaded();
  }, [s.cached, refreshDownloaded]);

  // Notices: the GPU fallback is a toast; the "setting not available" note fades after 3 s.
  useEffect(() => {
    if (s.notice?.kind === "gpu-fallback") {
      toast.show(
        "Your graphics card produced noise with this model, switched to the processor. Slower, but it works.",
      );
      controller.dismissNotice();
    } else if (s.notice?.kind === "setting-dropped") {
      const t = setTimeout(() => controller.dismissNotice(), 3000);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [s.notice, controller, toast]);

  // Keyboard shortcuts (docs/DESIGN.md §6.12).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      const typing =
        t instanceof HTMLInputElement ||
        t instanceof HTMLTextAreaElement ||
        t instanceof HTMLSelectElement ||
        t?.isContentEditable;
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        const from = e.shiftKey ? (area.current?.selectionStart ?? 0) : 0;
        if (
          e.shiftKey &&
          controller.state.generatedText === controller.state.text
        )
          void controller.replayFrom(from);
        else void controller.speak(from ? { from } : {});
      } else if (
        e.key === " " &&
        !typing &&
        t?.tagName !== "BUTTON" &&
        t?.tagName !== "A" &&
        (s.phase === "playing" || s.phase === "paused")
      ) {
        e.preventDefault();
        void controller.togglePause();
      } else if (e.key === "?" && !typing) {
        setShortcuts(true);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [controller, s.phase]);

  const busy = isBusy(s.phase);
  const loading =
    s.phase === "downloading" ||
    s.phase === "preparing" ||
    s.phase === "starting";
  const pct = s.totalBytes
    ? Math.min(100, (s.loadedBytes / s.totalBytes) * 100)
    : 0;
  const mainSettings = model.settings
    .filter((x) => settingTier(x) === "main")
    .slice(0, 2);
  const err = s.error ? errorText(s.error) : null;
  const retry = () => {
    controller.clearError();
    void controller.speak();
  };

  const primary = () => {
    if (s.phase === "playing") return void controller.pause();
    if (s.phase === "paused") return void controller.resume();
    void controller.speak();
  };
  const primaryLabel =
    s.phase === "playing"
      ? "Pause"
      : s.phase === "paused"
        ? "Play"
        : speakLabel(s, model);

  return (
    <div className="tool" data-phase={s.phase} data-testid="tool">
      <VoiceFieldView
        ref={fieldRef}
        state={s}
        onKind={setFieldKind}
        {...(forceRenderer ? { force: forceRenderer } : {})}
      />
      <div className="tool__top">
        <button
          type="button"
          className="voice-chip"
          aria-haspopup="dialog"
          onClick={() => setPicker(true)}
          data-testid="voice-chip"
        >
          <Dot modelId={model.id} voiceId={voice.id} />
          <span className="voice-chip__name">{voice.name}</span>
          <span className="voice-chip__meta">
            {model.name} · {languageName(voice.languages[0] ?? "en")}
          </span>
          <span aria-hidden="true">▾</span>
          <span className="sr-only">Change voice</span>
        </button>
        {!s.online && s.cached && (
          <span className="badge badge-neutral">Offline</span>
        )}
      </div>

      {s.phase === "idle" && !s.cached && model.bytes > 0 && (
        <p className="tool__card" data-testid="download-card">
          <strong>{model.name}</strong> · {formatBytes(model.bytes)} · downloads
          once, then works offline
        </p>
      )}

      <div className="tool__text">
        <label htmlFor="tool-text" className="sr-only">
          Text to speak
        </label>
        <textarea
          id="tool-text"
          ref={area}
          value={s.text}
          maxLength={controller.textLimit}
          rows={7}
          placeholder="Type or paste the text you want to hear."
          onChange={(e) => {
            controller.setText(e.target.value);
            fieldRef.current?.ripple();
          }}
          onClick={(e) => {
            // Click a sentence while there is audio for this text: replay from there.
            const ta = e.currentTarget;
            const playable =
              s.phase === "playing" ||
              s.phase === "paused" ||
              s.phase === "done";
            if (
              playable &&
              s.generatedText === s.text &&
              ta.selectionStart === ta.selectionEnd
            )
              void controller.replayFrom(ta.selectionStart);
          }}
        />
        <HighlightOverlay controller={controller} state={s} area={area} />
      </div>

      <div className="tool__bar">
        <span className="tool__count tabular" data-testid="char-count">
          {s.text.length.toLocaleString("en-US")} /{" "}
          {(controller.textLimit || TOOL_TEXT_LIMIT).toLocaleString("en-US")}
        </span>
        {mainSettings.map((setting) => (
          <div key={setting.key} className="tool__main-setting">
            <SettingControl
              setting={setting}
              value={s.settings[setting.key]}
              onChange={(v) => controller.setSetting(setting.key, v)}
            />
          </div>
        ))}
        <button
          type="button"
          className="btn btn-ghost"
          aria-expanded={more}
          aria-controls="tool-more"
          onClick={() => setMore((m) => !m)}
        >
          More {more ? "▴" : "▾"}
        </button>
      </div>

      {more && (
        <MorePanel
          model={model}
          state={s}
          gpuAvailable={gpu}
          onSetting={(k, v) => controller.setSetting(k, v)}
          onReset={() => controller.resetSettings()}
          onFormat={(f) => controller.setFormat(f)}
          onPause={(ms) => controller.setPauseMs(ms)}
          onCpu={(cpu) => controller.setDevicePreference(cpu ? "cpu" : "auto")}
          onManage={() => setManager(true)}
        />
      )}

      <div className="tool__actions">
        <button
          type="button"
          className={`btn btn-primary tool__speak${s.phase === "starting" ? " is-pulsing" : ""}`}
          disabled={loading || !s.text.trim()}
          onClick={primary}
          data-testid="speak"
        >
          {primaryLabel}
        </button>
        {busy && (
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => controller.stop()}
            data-testid="stop"
          >
            {loading ? "Cancel" : "Stop"}
          </button>
        )}
        <button
          type="button"
          className={`btn ${s.phase === "done" ? "btn-primary" : "btn-secondary"}`}
          disabled={!s.hasAudio || s.exporting || busy}
          onClick={() => void controller.download("mp3")}
        >
          MP3
        </button>
        <button
          type="button"
          className={`btn ${s.phase === "done" ? "btn-primary" : "btn-secondary"}`}
          disabled={!s.hasAudio || s.exporting || busy}
          onClick={() => void controller.download("wav")}
        >
          WAV
        </button>
        {fieldKind === "poster" && (
          <LevelMeter active={s.phase === "playing"} />
        )}
        <span className="tool__private">Runs on your device</span>
      </div>

      {(s.phase === "downloading" || s.phase === "preparing") && (
        <div className="progress" data-testid="progress">
          {s.phase === "downloading" ? (
            <div
              className="progress__bar"
              role="progressbar"
              aria-label="Download progress"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(pct)}
            >
              <span style={{ width: `${pct}%` }} />
            </div>
          ) : (
            <div
              className="progress__bar progress__bar--indeterminate"
              role="progressbar"
              aria-label="Getting the voice ready"
            >
              <span />
            </div>
          )}
          <p className="progress__text tabular">
            {statusText(s)}
            {s.phase === "downloading" && eta(s.etaSeconds)
              ? ` · ${eta(s.etaSeconds)}`
              : ""}
          </p>
        </div>
      )}

      <p className="tool__status" data-testid="status">
        {s.phase !== "downloading" && s.phase !== "preparing"
          ? statusText(s)
          : ""}
        {s.device &&
        s.phase !== "done" &&
        s.phase !== "idle" &&
        s.phase !== "error"
          ? ` · ${deviceName(s.device)}`
          : ""}
      </p>
      <div
        className="sr-only"
        role="status"
        aria-live="polite"
        data-testid="live"
      >
        {liveText(s)}
      </div>

      {s.phase === "playing" || s.phase === "paused" || s.phase === "done" ? (
        <div className="tool__time tabular" aria-hidden="true">
          {fmt(s.position)} / {fmt(s.duration)}
        </div>
      ) : null}

      {err && s.error && (
        <div className="notice notice--bad" role="alert" data-testid="error">
          <strong>{err.title}</strong>
          <p>{err.body}</p>
          <div className="notice__actions">
            {err.actions.includes("retry") && (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={retry}
              >
                Try again
              </button>
            )}
            {err.actions.includes("space") && (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setManager(true)}
              >
                Free up space
              </button>
            )}
            {err.actions.includes("voice") && (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setPicker(true)}
              >
                Use another voice
              </button>
            )}
          </div>
          <p className="help">Error code: {s.error.code}</p>
        </div>
      )}

      {s.notice?.kind === "slow" && (
        <div className="notice notice--warn" data-testid="slow-note">
          <p>
            This voice is slow on your device.
            {s.notice.suggestion
              ? ` Try ${s.notice.suggestion.name}, a smaller download.`
              : ""}
          </p>
          {s.notice.suggestion && (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                const sug =
                  s.notice?.kind === "slow" ? s.notice.suggestion : null;
                const m = sug && catalog.find((c) => c.id === sug.modelId);
                if (m?.voices[0])
                  void controller.selectVoice(m.id, m.voices[0].id);
              }}
            >
              Switch to {s.notice.suggestion.name}
            </button>
          )}
        </div>
      )}
      {s.notice?.kind === "setting-dropped" && (
        <p className="notice notice--info" role="status">
          {s.notice.labels.join(", ")}{" "}
          {s.notice.labels.length > 1 ? "are" : "is"}n&apos;t available for{" "}
          {model.name}.
        </p>
      )}

      {(busy || s.phase === "starting") && (
        <div
          className="miniplayer"
          data-testid="miniplayer"
          role="group"
          aria-label="Playback"
        >
          <button
            type="button"
            className="btn btn-primary"
            onClick={primary}
            disabled={loading}
          >
            {s.phase === "paused" ? "Play" : "Pause"}
          </button>
          <progress
            max={Math.max(s.duration, 0.001)}
            value={s.position}
            aria-label="Playback position"
          />
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => controller.stop()}
          >
            {loading ? "Cancel" : "Stop"}
          </button>
        </div>
      )}

      <VoicePicker
        open={picker}
        onClose={() => setPicker(false)}
        catalog={catalog}
        downloaded={downloaded}
        recent={s.recent}
        currentModelId={model.id}
        currentVoiceId={voice.id}
        language={language}
        presetModelId={presetModelId}
        onSelect={(m, v) => void controller.selectVoice(m, v)}
      />
      <Manager
        open={manager}
        onClose={() => setManager(false)}
        load={() => controller.listDownloaded()}
        remove={async (id) => {
          await controller.removeDownloaded(id);
          await refreshDownloaded();
        }}
      />
      <Sheet
        open={shortcuts}
        onClose={() => setShortcuts(false)}
        title="Keyboard shortcuts"
        side="right"
      >
        <dl className="shortcuts">
          <dt>
            <kbd>Ctrl</kbd> / <kbd>⌘</kbd> + <kbd>Enter</kbd>
          </dt>
          <dd>Speak</dd>
          <dt>
            <kbd>Ctrl</kbd> / <kbd>⌘</kbd> + <kbd>Shift</kbd> + <kbd>Enter</kbd>
          </dt>
          <dd>Speak from the sentence at the cursor</dd>
          <dt>Click a sentence</dt>
          <dd>Replay from there (while it has audio)</dd>
          <dt>
            <kbd>Space</kbd>
          </dt>
          <dd>Play or pause (when not typing)</dd>
          <dt>
            <kbd>?</kbd>
          </dt>
          <dd>This list</dd>
        </dl>
      </Sheet>
    </div>
  );
}
