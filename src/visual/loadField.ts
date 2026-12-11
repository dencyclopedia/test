// Loads a renderer for the Voice Field. `three` is only reached through the dynamic import below,
// after the page is idle (docs/DESIGN.md §5.3).
import {
  chooseRenderer,
  detectEnv,
  type FieldEnv,
  type RendererKind,
} from "./logic";
import type { FieldOptions, FieldRenderer } from "./types";

export interface LoadedField {
  kind: RendererKind;
  renderer: FieldRenderer | null;
  /** The canvas the renderer draws on (a fresh one after a WebGL failure). */
  canvas: HTMLCanvasElement | null;
}

/** requestIdleCallback with a 1.5 s timeout (Safari has no requestIdleCallback). */
export function whenIdle(): Promise<void> {
  return new Promise((resolve) => {
    if ("requestIdleCallback" in window)
      window.requestIdleCallback(() => resolve(), { timeout: 1500 });
    else setTimeout(resolve, 1500);
  });
}

export async function loadField(
  opts: FieldOptions,
  env: FieldEnv = detectEnv(),
  force?: RendererKind,
): Promise<LoadedField> {
  const kind = force ?? chooseRenderer(env);
  if (kind === "poster") return { kind, renderer: null, canvas: null };
  try {
    if (kind === "webgl") {
      const { VoiceField } = await import("./VoiceField");
      return { kind, renderer: new VoiceField(opts), canvas: opts.canvas };
    }
    const { Field2D } = await import("./field2d");
    return { kind: "2d", renderer: new Field2D(opts), canvas: opts.canvas };
  } catch {
    // WebGL failed to start (blocked, no GPU process): fall back to the 2D canvas, then the poster.
    // A canvas that failed to give WebGL cannot give 2D, so the 2D attempt gets a fresh one.
    if (kind === "webgl")
      return loadField(
        { ...opts, canvas: document.createElement("canvas") },
        env,
        "2d",
      );
    return { kind: "poster", renderer: null, canvas: null };
  }
}
