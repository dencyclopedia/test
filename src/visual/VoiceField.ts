// The Voice Field: one THREE.Points cloud whose vertex shader does all the motion; the CPU only
// updates uniforms each frame (docs/DESIGN.md §5.2). Imported dynamically, never in the initial bundle.
import {
  AdditiveBlending,
  NormalBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  PerspectiveCamera,
  Points,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";
import {
  crossfade,
  frameCap,
  hexToRgb,
  PRESETS,
  pointCount,
  rng,
  smooth,
  spherePoints,
  type Audio3,
} from "./logic";
import type { FieldOptions, FieldRenderer } from "./types";

const VERTEX = /* glsl */ `
uniform float uTime, uCohesion, uLow, uMid, uHigh, uLevel, uPixel, uReform, uFlash, uWait, uMix;
uniform vec3 uColorA, uColorB, uGlowA, uGlowB;
uniform float uRipAge[4];
uniform vec3 uRipDir[4];
attribute vec3 aSeed;
varying vec3 vColor;
varying float vAlpha;

vec3 drift(vec3 p, float t) {
  return vec3(
    sin(p.y * 3.1 + t * 0.40) + sin(p.z * 2.3 - t * 0.30),
    sin(p.z * 3.7 + t * 0.35) + sin(p.x * 2.1 + t * 0.25),
    sin(p.x * 3.3 + t * 0.30) + sin(p.y * 2.7 - t * 0.20)) * 0.5;
}

void main() {
  vec3 dir = normalize(position);
  float breathe = 1.0 + 0.02 * sin(uTime * 6.2831853 / 6.0) + 0.03 * uWait * sin(uTime * 5.0);
  // Low frequencies push the radius out; mid frequencies travel as waves along latitude.
  float wave = sin(dir.y * 8.0 - uTime * 3.0) * uMid * 0.14;
  float radius = (1.0 + uLow * 0.38 + wave) * breathe;
  vec3 p = dir * radius + drift(dir * 1.5 + aSeed, uTime) * (0.05 + uLevel * 0.05);

  for (int i = 0; i < 4; i++) {
    float d = acos(clamp(dot(dir, uRipDir[i]), -1.0, 1.0));
    float a = uRipAge[i];
    float w = exp(-pow((d - a * 1.7) * 5.0, 2.0)) * exp(-a * 1.3);
    p += dir * w * 0.13;
  }

  // Scattered state: each point sits far out at its own seed direction and assembles with cohesion.
  vec3 away = normalize(aSeed * 2.0 - 1.0 + dir * 0.25);
  vec3 scattered = away * (2.5 + aSeed.x * 1.1);
  float c = clamp(uCohesion * 1.25 - aSeed.y * 0.25, 0.0, 1.0);
  c = c * c * (3.0 - 2.0 * c);
  c *= 1.0 - uReform * 0.55;
  p = mix(scattered, p, c);

  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = (2.4 + uHigh * 2.6 * aSeed.z + uFlash * 2.2 + (1.0 - c) * 0.4) * uPixel * (4.0 / -mv.z);

  vColor = mix(mix(uColorA, uGlowA, aSeed.z * 0.6), mix(uColorB, uGlowB, aSeed.z * 0.6), uMix);
  vColor += vec3(uFlash * 0.35);
  vAlpha = (0.3 + 0.7 * c) * (0.7 + 0.3 * aSeed.z) + uFlash * 0.3;
}
`;

const FRAGMENT = /* glsl */ `
varying vec3 vColor;
varying float vAlpha;
void main() {
  float d = length(gl_PointCoord - 0.5);
  if (d > 0.5) discard;
  float a = smoothstep(0.5, 0.0, d);
  gl_FragColor = vec4(vColor, a * vAlpha);
}
`;

export class VoiceField implements FieldRenderer {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera: PerspectiveCamera;
  private readonly material: ShaderMaterial;
  private readonly geometry = new BufferGeometry();
  private readonly points: Points;
  private readonly full: number;
  private raf = 0;
  private last = 0;
  private time = 0;
  private running = false;
  private economy = false;
  private mobile: boolean;
  private cohesion = 1;
  private cohesionTarget = 1;
  private audio: Audio3 = { low: 0, mid: 0, high: 0, level: 0 };
  private audioTarget: Audio3 = { low: 0, mid: 0, high: 0, level: 0 };
  private pointer = new Vector2();
  private pointerTarget = new Vector2();
  private flashV = 0;
  private reformV = 0;
  private ripples: { age: number; dir: Vector3 }[] = [];
  private rand = rng(42);
  private fade = {
    from: [0, 0, 0, 0, 0, 0],
    to: [0, 0, 0, 0, 0, 0],
    start: -1,
  };
  private readonly onLost: (() => void) | undefined;
  private readonly onLostHandler = (e: Event) => {
    e.preventDefault();
    this.onLost?.();
  };
  private readonly canvas: HTMLCanvasElement;

  constructor(opts: FieldOptions) {
    this.canvas = opts.canvas;
    this.mobile = opts.mobile;
    this.onLost = opts.onContextLost;
    this.renderer = new WebGLRenderer({
      canvas: opts.canvas,
      alpha: true,
      antialias: false,
      powerPreference: "low-power",
    });
    this.renderer.setClearColor(0x000000, 0);
    opts.canvas.addEventListener("webglcontextlost", this.onLostHandler);

    this.camera = new PerspectiveCamera(40, 1, 0.1, 20);
    this.camera.position.z = PRESETS[opts.preset].distance;

    this.full = pointCount(opts.preset, opts.mobile, false);
    const pos = spherePoints(this.full);
    const seed = new Float32Array(this.full * 3);
    const r = rng(7);
    for (let i = 0; i < seed.length; i++) seed[i] = r();
    this.geometry.setAttribute("position", new BufferAttribute(pos, 3));
    this.geometry.setAttribute("aSeed", new BufferAttribute(seed, 3));

    const [c, g] = [hexToRgb(opts.core), hexToRgb(opts.glow)];
    this.material = new ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uCohesion: { value: 1 },
        uLow: { value: 0 },
        uMid: { value: 0 },
        uHigh: { value: 0 },
        uLevel: { value: 0 },
        uPixel: { value: 1 },
        uReform: { value: 0 },
        uFlash: { value: 0 },
        uWait: { value: 0 },
        uMix: { value: 0 },
        uColorA: { value: new Color(...c) },
        uColorB: { value: new Color(...c) },
        uGlowA: { value: new Color(...g) },
        uGlowB: { value: new Color(...g) },
        uRipAge: { value: [9, 9, 9, 9] },
        uRipDir: {
          value: [
            new Vector3(0, 1, 0),
            new Vector3(0, 1, 0),
            new Vector3(0, 1, 0),
            new Vector3(0, 1, 0),
          ],
        },
      },
    });
    this.points = new Points(this.geometry, this.material);
    this.scene.add(this.points);
  }

  setColors(core: string, glow: string): void {
    const u = this.material.uniforms as Record<
      string,
      { value: Color | number }
    >;
    // Start the cross-fade from what is currently shown.
    const mix = u["uMix"]!.value as number;
    const from =
      mix < 0.5
        ? [u["uColorA"]!.value, u["uGlowA"]!.value]
        : [u["uColorB"]!.value, u["uGlowB"]!.value];
    (u["uColorA"]!.value as Color).copy(from[0] as Color);
    (u["uGlowA"]!.value as Color).copy(from[1] as Color);
    (u["uColorB"]!.value as Color).setRGB(...hexToRgb(core));
    (u["uGlowB"]!.value as Color).setRGB(...hexToRgb(glow));
    this.fade.start = this.time * 1000;
    u["uMix"]!.value = 0;
  }
  setTheme(theme: "dark" | "light"): void {
    this.material.blending =
      theme === "dark" ? AdditiveBlending : NormalBlending;
    this.material.needsUpdate = true;
  }
  setCohesion(v: number): void {
    this.cohesionTarget = v;
  }
  setAudio(a: Audio3): void {
    this.audioTarget = a;
  }
  setWaiting(w: boolean): void {
    this.material.uniforms["uWait"]!.value = w ? 1 : 0;
  }
  setEconomy(on: boolean): void {
    if (on === this.economy) return;
    this.economy = on;
    this.geometry.setDrawRange(0, on ? Math.floor(this.full / 2) : this.full);
  }
  ripple(): void {
    const d = new Vector3(
      this.rand() * 2 - 1,
      this.rand() * 2 - 1,
      this.rand() * 2 - 1,
    ).normalize();
    this.ripples.push({ age: 0, dir: d });
    if (this.ripples.length > 4) this.ripples.shift();
  }
  setPointer(x: number, y: number): void {
    this.pointerTarget.set(x, y);
  }
  flash(): void {
    this.flashV = 1;
  }
  reform(): void {
    this.reformV = 1;
  }

  resize(width: number, height: number, dpr: number): void {
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
    this.material.uniforms["uPixel"]!.value = dpr * Math.max(1, height / 260);
    this.renderOnce();
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  }
  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  private readonly frame = (now: number) => {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this.frame);
    const cap = frameCap(this.mobile, this.economy);
    if (now - this.last < 1000 / cap - 1) return;
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    this.update(dt);
    this.renderer.render(this.scene, this.camera);
  };

  /** Draw one frame without the loop (after a resize, or for a poster). */
  renderOnce(): void {
    this.update(0);
    this.renderer.render(this.scene, this.camera);
  }

  /** Jump to a fixed, fully assembled state at time `t`: used to render the posters. */
  still(t: number): void {
    this.time = t;
    this.cohesion = this.cohesionTarget;
    this.audio = { ...this.audioTarget };
    this.update(0);
    this.renderer.render(this.scene, this.camera);
  }

  private update(dt: number): void {
    this.time += dt;
    const u = this.material.uniforms as Record<
      string,
      { value: number | number[] | Vector3[] }
    >;
    this.cohesion = smooth(this.cohesion, this.cohesionTarget, dt, 0.25);
    for (const k of ["low", "mid", "high", "level"] as const)
      this.audio[k] = smooth(this.audio[k], this.audioTarget[k], dt, 0.06);
    this.pointer.x = smooth(this.pointer.x, this.pointerTarget.x, dt, 0.25);
    this.pointer.y = smooth(this.pointer.y, this.pointerTarget.y, dt, 0.25);
    this.flashV = smooth(this.flashV, 0, dt, 0.25);
    this.reformV = smooth(this.reformV, 0, dt, 0.2);
    if (this.fade.start >= 0) {
      const t = crossfade(this.time * 1000 - this.fade.start);
      u["uMix"]!.value = t;
    }
    // Lean 3-5 degrees toward the pointer.
    this.points.rotation.y = this.pointer.x * 0.07 + this.time * 0.05;
    this.points.rotation.x = -this.pointer.y * 0.07;

    u["uTime"]!.value = this.time;
    u["uCohesion"]!.value = this.cohesion;
    u["uLow"]!.value = this.audio.low;
    u["uMid"]!.value = this.audio.mid;
    u["uHigh"]!.value = this.audio.high;
    u["uLevel"]!.value = this.audio.level;
    u["uFlash"]!.value = this.flashV;
    u["uReform"]!.value = this.reformV;
    const ages = u["uRipAge"]!.value as number[];
    const dirs = u["uRipDir"]!.value as Vector3[];
    for (let i = 0; i < 4; i++) {
      const r = this.ripples[i];
      if (r) {
        r.age += dt;
        ages[i] = r.age;
        dirs[i]!.copy(r.dir);
      } else ages[i] = 9;
    }
    this.ripples = this.ripples.filter((r) => r.age < 3);
  }

  dispose(): void {
    this.stop();
    this.canvas.removeEventListener("webglcontextlost", this.onLostHandler);
    this.geometry.dispose();
    this.material.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}
