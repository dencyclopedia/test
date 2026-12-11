// React wrapper for the Voice Field (docs/DESIGN.md §5.2). It shows the poster at once, loads a
// renderer after idle if the device qualifies, and forwards tool state to it.
import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import { analyserLevels } from "../core/store";
import { voiceColor, type Theme } from "../design/voiceColor";
import type { ToolState } from "../tool/controller";
import { loadField, whenIdle } from "./loadField";
import {
  bandsToAudio,
  dprFor,
  fieldTarget,
  lighten,
  rateLimiter,
  type PresetName,
  type RendererKind,
} from "./logic";
import posterDark from "./poster/voice-field-dark.webp";
import posterLight from "./poster/voice-field-light.webp";
import type { FieldRenderer } from "./types";

export interface FieldHandle {
  /** A keystroke ripple (rate-limited to 10 per second). */
  ripple(): void;
}

interface Props {
  state: Pick<
    ToolState,
    "phase" | "loadedBytes" | "totalBytes" | "modelId" | "voiceId"
  >;
  preset?: PresetName;
  onKind?: (kind: RendererKind) => void;
  /** Dev and tests: force a renderer instead of detecting. */
  force?: RendererKind;
  /** Poster rendering: draw one still frame at this time (seconds) and stop. */
  stillTime?: number;
}

const theme = (): Theme =>
  document.documentElement.dataset["theme"] === "light" ? "light" : "dark";
const src = (m: string | { src: string }) =>
  typeof m === "string" ? m : m.src;

export const VoiceFieldView = forwardRef<FieldHandle, Props>(
  function VoiceFieldView(
    { state, preset = "compact", onKind, force, stillTime },
    ref,
  ) {
    const wrap = useRef<HTMLDivElement>(null);
    const field = useRef<FieldRenderer | null>(null);
    const first = useRef(true);
    const lastVoice = useRef(`${state.modelId}/${state.voiceId}`);
    const lastPhase = useRef(state.phase);
    const [kind, setKind] = useState<RendererKind | "loading">("loading");
    const allow = useRef(rateLimiter(10));

    useImperativeHandle(ref, () => ({
      ripple() {
        if (allow.current()) field.current?.ripple();
      },
    }));

    const colorsFor = () => {
      const th = theme();
      const core = voiceColor(state.modelId, state.voiceId, th).core;
      return { core, glow: lighten(core, th === "dark" ? 0.4 : -0.2) };
    };

    // Load a renderer once the page is idle, and tear it down on unmount.
    useEffect(() => {
      let cancelled = false;
      let cleanup = () => {};
      void (async () => {
        await whenIdle();
        if (cancelled || !wrap.current) return;
        const mobile = matchMedia("(max-width: 767px)").matches;
        const canvas = document.createElement("canvas");
        canvas.className = "voice-field__canvas";
        canvas.setAttribute("aria-hidden", "true");
        wrap.current.append(canvas);
        const c = colorsFor();
        const res = await loadField(
          { canvas, preset, mobile, ...c, onContextLost: () => swapTo2d() },
          undefined,
          force,
        );
        if (cancelled) {
          res.renderer?.dispose();
          canvas.remove();
          return;
        }
        if (res.canvas !== canvas) {
          canvas.remove();
          if (res.canvas) wrap.current.append(res.canvas);
        }
        if (!res.renderer) canvas.remove();
        field.current = res.renderer;
        setKind(res.kind);
        onKind?.(res.kind);
        if (!res.renderer) return;
        const r = res.renderer;
        const target = res.canvas!;

        const resize = () => {
          const b = wrap.current!.getBoundingClientRect();
          r.resize(
            Math.max(1, b.width),
            Math.max(1, b.height),
            dprFor(devicePixelRatio),
          );
        };
        resize();
        const ro = new ResizeObserver(resize);
        ro.observe(wrap.current);
        let visible = true;
        const sync = () => (visible && !document.hidden ? r.start() : r.stop());
        const io = new IntersectionObserver((entries) => {
          visible = entries.some((e) => e.isIntersecting);
          sync();
        });
        io.observe(wrap.current);
        document.addEventListener("visibilitychange", sync);
        const onMove = (e: PointerEvent) => {
          const b = wrap.current!.getBoundingClientRect();
          r.setPointer(
            Math.max(-1, Math.min(1, ((e.clientX - b.left) / b.width) * 2 - 1)),
            Math.max(-1, Math.min(1, ((e.clientY - b.top) / b.height) * 2 - 1)),
          );
        };
        window.addEventListener("pointermove", onMove, { passive: true });
        r.setTheme(theme());
        const mo = new MutationObserver(() => {
          const n = colorsFor();
          r.setTheme(theme());
          r.setColors(n.core, n.glow);
        });
        mo.observe(document.documentElement, {
          attributes: true,
          attributeFilter: ["data-theme"],
        });
        if (stillTime !== undefined && r.still) {
          r.setCohesion(1);
          r.still(stillTime);
          wrap.current.dataset["still"] = "ready";
        } else sync();
        cleanup = () => {
          ro.disconnect();
          io.disconnect();
          mo.disconnect();
          document.removeEventListener("visibilitychange", sync);
          window.removeEventListener("pointermove", onMove);
          r.dispose();
          target.remove();
          field.current = null;
        };
      })();

      // WebGL context loss: replace the renderer with the 2D canvas without any visible error.
      function swapTo2d() {
        cleanup();
        void (async () => {
          if (cancelled || !wrap.current) return;
          const canvas = document.createElement("canvas");
          canvas.className = "voice-field__canvas";
          canvas.setAttribute("aria-hidden", "true");
          wrap.current.append(canvas);
          const res = await loadField(
            { canvas, preset, mobile: false, ...colorsFor() },
            undefined,
            "2d",
          );
          field.current = res.renderer;
          setKind(res.kind);
          onKind?.(res.kind);
          const b = wrap.current.getBoundingClientRect();
          res.renderer?.resize(b.width, b.height, dprFor(devicePixelRatio));
          res.renderer?.start();
        })();
      }
      return () => {
        cancelled = true;
        cleanup();
      };
    }, []);

    // Tool state -> field.
    const t = fieldTarget(state);
    useEffect(() => {
      const r = field.current;
      r?.setCohesion(t.cohesion);
      r?.setWaiting(t.waiting);
      r?.setEconomy(t.synthesizing);
      if (
        lastPhase.current === "downloading" &&
        state.phase !== "downloading" &&
        state.phase !== "idle"
      )
        r?.flash();
      lastPhase.current = state.phase;
    }, [t.cohesion, t.waiting, t.synthesizing, state.phase, kind]);

    // Voice change: colours cross-fade and the shape re-forms.
    useEffect(() => {
      const r = field.current;
      const key = `${state.modelId}/${state.voiceId}`;
      const c = colorsFor();
      r?.setColors(c.core, c.glow);
      if (!first.current && key !== lastVoice.current) r?.reform();
      first.current = false;
      lastVoice.current = key;
    }, [state.modelId, state.voiceId, kind]);

    // Audio -> field while speaking.
    useEffect(() => {
      const r = field.current;
      if (!r || !t.speaking) {
        r?.setAudio({ low: 0, mid: 0, high: 0, level: 0 });
        return undefined;
      }
      let id = 0;
      const tick = () => {
        r.setAudio(bandsToAudio(analyserLevels.bands, analyserLevels.level));
        id = requestAnimationFrame(tick);
      };
      id = requestAnimationFrame(tick);
      return () => cancelAnimationFrame(id);
    }, [t.speaking, kind]);

    return (
      <div
        ref={wrap}
        className="voice-field"
        data-preset={preset}
        data-renderer={kind}
        data-cohesion={t.cohesion.toFixed(1)}
        aria-hidden="true"
      >
        <img
          className="voice-field__poster voice-field__poster--dark"
          src={src(posterDark)}
          alt=""
          width="640"
          height="320"
          decoding="async"
          hidden={kind === "webgl" || kind === "2d"}
        />
        <img
          className="voice-field__poster voice-field__poster--light"
          src={src(posterLight)}
          alt=""
          width="640"
          height="320"
          decoding="async"
          hidden={kind === "webgl" || kind === "2d"}
        />
      </div>
    );
  },
);

/** A thin level bar for visitors who have reduced motion on: the poster is still, this shows sound. */
export function LevelMeter({ active }: { active: boolean }) {
  const bar = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!active) {
      if (bar.current) bar.current.style.transform = "scaleX(0)";
      return undefined;
    }
    let id = 0;
    const tick = () => {
      if (bar.current)
        bar.current.style.transform = `scaleX(${Math.min(1, analyserLevels.level * 3)})`;
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [active]);
  return (
    <span className="level-meter" aria-hidden="true">
      <span ref={bar} />
    </span>
  );
}
