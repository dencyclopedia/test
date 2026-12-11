import type { Audio3, PresetName } from "./logic";

/** What both renderers (WebGL and 2D) implement; the island talks only to this. */
export interface FieldRenderer {
  /** Colours of the current voice (core and glow, hex). */
  setColors(core: string, glow: string): void;
  /** Dark pages glow (additive blending); light pages need normal blending to stay visible. */
  setTheme(theme: "dark" | "light"): void;
  setCohesion(value: number): void;
  setAudio(audio: Audio3): void;
  /** Idle pulse while an engine prepares. */
  setWaiting(waiting: boolean): void;
  /** Economy mode while synthesizing: half the points and 30 fps. */
  setEconomy(on: boolean): void;
  ripple(): void;
  /** Pointer in -1..1 canvas coordinates, or null when it left. */
  setPointer(x: number, y: number): void;
  /** One-off flash when a download completes. */
  flash(): void;
  /** Visual "new person stepped in" when the voice changes. */
  reform(): void;
  /** Render one fixed frame at time `t` seconds (posters). */
  still?(t: number): void;
  resize(width: number, height: number, dpr: number): void;
  start(): void;
  stop(): void;
  dispose(): void;
}

export interface FieldOptions {
  canvas: HTMLCanvasElement;
  preset: PresetName;
  mobile: boolean;
  core: string;
  glow: string;
  onContextLost?: () => void;
}
