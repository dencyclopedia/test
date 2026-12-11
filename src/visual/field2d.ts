// 2D fallback for the Voice Field (docs/DESIGN.md §5.4): concentric rings of dots that scale and
// shimmer with the same audio values. Used when WebGL2 is missing or the device is low on memory.
import { frameCap, smooth, type Audio3 } from "./logic";
import type { FieldOptions, FieldRenderer } from "./types";

export class Field2D implements FieldRenderer {
  private readonly ctx: CanvasRenderingContext2D;
  private core: string;
  private glow: string;
  private w = 300;
  private h = 150;
  private dpr = 1;
  private time = 0;
  private last = 0;
  private raf = 0;
  private running = false;
  private cohesion = 1;
  private cohesionTarget = 1;
  private audio: Audio3 = { low: 0, mid: 0, high: 0, level: 0 };
  private audioTarget: Audio3 = { low: 0, mid: 0, high: 0, level: 0 };
  private ripples: number[] = [];
  private flashV = 0;
  private economy = false;
  private readonly mobile: boolean;

  constructor(opts: FieldOptions) {
    const ctx = opts.canvas.getContext("2d");
    if (!ctx) throw new Error("2D canvas is not available");
    this.ctx = ctx;
    this.core = opts.core;
    this.glow = opts.glow;
    this.mobile = opts.mobile;
  }

  setColors(core: string, glow: string) {
    this.core = core;
    this.glow = glow;
  }
  setTheme() {}
  setCohesion(v: number) {
    this.cohesionTarget = v;
  }
  setAudio(a: Audio3) {
    this.audioTarget = a;
  }
  setWaiting() {}
  setEconomy(on: boolean) {
    this.economy = on;
  }
  ripple() {
    this.ripples.push(0);
    if (this.ripples.length > 3) this.ripples.shift();
  }
  setPointer() {}
  flash() {
    this.flashV = 1;
  }
  reform() {
    this.cohesion = Math.min(this.cohesion, 0.5);
  }
  resize(width: number, height: number, dpr: number) {
    this.w = width;
    this.h = height;
    this.dpr = dpr;
    this.ctx.canvas.width = Math.round(width * dpr);
    this.ctx.canvas.height = Math.round(height * dpr);
    this.draw();
  }
  start() {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  }
  stop() {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }
  dispose() {
    this.stop();
  }

  private readonly frame = (now: number) => {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this.frame);
    if (
      now - this.last <
      1000 / Math.min(30, frameCap(this.mobile, this.economy)) - 1
    )
      return;
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    this.time += dt;
    this.cohesion = smooth(this.cohesion, this.cohesionTarget, dt, 0.25);
    for (const k of ["low", "mid", "high", "level"] as const)
      this.audio[k] = smooth(this.audio[k], this.audioTarget[k], dt, 0.08);
    this.flashV = smooth(this.flashV, 0, dt, 0.25);
    this.ripples = this.ripples.map((r) => r + dt).filter((r) => r < 2);
    this.draw();
  };

  private draw() {
    const { ctx, w, h, dpr } = this;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const cx = w / 2;
    const cy = h / 2;
    const base = Math.min(w, h) * 0.34;
    const rings = 7;
    for (let r = 1; r <= rings; r++) {
      const f = r / rings;
      const n = 10 + r * 7;
      const wave = Math.sin(this.time * 2 - r * 0.8) * this.audio.mid * 0.1;
      const ripple = this.ripples.reduce(
        (s, age) => s + Math.exp(-Math.pow((f - age * 0.8) * 6, 2)) * 0.06,
        0,
      );
      const radius =
        base *
          f *
          (1 +
            0.02 * Math.sin(this.time + r) +
            this.audio.low * 0.35 +
            wave +
            ripple) *
          (0.4 + 0.6 * this.cohesion) +
        (1 - this.cohesion) * (r * 6);
      ctx.fillStyle = r % 2 ? this.core : this.glow;
      ctx.globalAlpha =
        (0.35 + 0.5 * f) * (0.35 + 0.65 * this.cohesion) + this.flashV * 0.3;
      const size = 1.1 + this.audio.high * 2.2 * ((r % 3) / 2) + this.flashV;
      for (let i = 0; i < n; i++) {
        const a =
          (i / n) * Math.PI * 2 +
          this.time * (0.1 + 0.02 * r) * (r % 2 ? 1 : -1);
        ctx.beginPath();
        ctx.arc(
          cx + Math.cos(a) * radius,
          cy + Math.sin(a) * radius,
          size,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }
}
