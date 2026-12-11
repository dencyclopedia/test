import { describe, expect, it } from "vitest";
import { contrast } from "../../src/design/color";
import {
  MIN_DOT_CONTRAST,
  MODEL_HUES,
  THEME_BG,
  voiceColor,
} from "../../src/design/voiceColor";

const VOICES = [
  "af_heart",
  "af_bella",
  "am_michael",
  "bf_emma",
  "M1",
  "F3",
  "en_US-lessac-medium",
  "alba",
  "x",
  "",
];

describe("voiceColor", () => {
  it("is stable for the same voice", () => {
    expect(voiceColor("kokoro", "af_heart", "dark")).toEqual(
      voiceColor("kokoro", "af_heart", "dark"),
    );
  });

  it("differs between voices and between models", () => {
    const a = voiceColor("kokoro", "af_heart", "dark").core;
    expect(voiceColor("kokoro", "af_bella", "dark").core).not.toBe(a);
    expect(voiceColor("piper", "af_heart", "dark").core).not.toBe(a);
  });

  it("is a hex colour plus a translucent glow", () => {
    const c = voiceColor("phonon", "v1", "light");
    expect(c.core).toMatch(/^#[0-9a-f]{6}$/);
    expect(c.glow).toMatch(/^rgb\(\d+ \d+ \d+ \/ 0\.35\)$/);
  });

  it.each(["dark", "light"] as const)(
    "dots have >= 3:1 contrast on bg and bg-raised (%s)",
    (theme) => {
      for (const model of [...Object.keys(MODEL_HUES), "unknown-model"]) {
        for (const voice of VOICES) {
          const { core } = voiceColor(model, voice, theme);
          for (const bg of [THEME_BG[theme].bg, THEME_BG[theme].raised]) {
            expect(
              contrast(core, bg),
              `${model}/${voice} on ${bg}`,
            ).toBeGreaterThanOrEqual(MIN_DOT_CONTRAST);
          }
        }
      }
    },
  );
});
