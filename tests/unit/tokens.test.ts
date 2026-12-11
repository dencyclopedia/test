import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { contrast } from "../../src/design/color";
import { THEME_BG } from "../../src/design/voiceColor";

const css = readFileSync(
  join(import.meta.dirname, "../../src/styles/tokens.css"),
  "utf8",
);

function tokens(theme: "dark" | "light"): Record<string, string> {
  const selector =
    theme === "dark" ? '[data-theme="dark"]' : '[data-theme="light"]';
  const block = css
    .split("}")
    .find((b) => b.includes(selector) && b.includes("--bg:"))!;
  return Object.fromEntries(
    [...block.matchAll(/--([a-z-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)].map((m) => [
      m[1]!,
      m[2]!,
    ]),
  );
}

describe.each(["dark", "light"] as const)("%s theme tokens", (theme) => {
  const t = tokens(theme);

  it("has the full token set", () => {
    for (const k of [
      "bg",
      "bg-raised",
      "bg-sunken",
      "line",
      "text",
      "text-muted",
      "text-faint",
      "accent",
      "accent-ink",
      "good",
      "warn",
      "bad",
    ]) {
      expect(t[k], k).toBeTruthy();
    }
  });

  it("keeps THEME_BG in voiceColor.ts in sync", () => {
    expect(THEME_BG[theme].bg).toBe(t["bg"]!.toLowerCase());
    expect(THEME_BG[theme].raised).toBe(t["bg-raised"]!.toLowerCase());
  });

  it.each(["bg", "bg-raised"])(
    "text and muted text meet AA (4.5:1) on %s",
    (surface) => {
      expect(contrast(t["text"]!, t[surface]!)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(t["text-muted"]!, t[surface]!)).toBeGreaterThanOrEqual(
        4.5,
      );
    },
  );

  it.each(["bg", "bg-raised"])(
    "accent, good, warn and bad meet AA text contrast on %s",
    (surface) => {
      for (const k of ["accent", "good", "warn", "bad"]) {
        expect(
          contrast(t[k]!, t[surface]!),
          `${k} on ${surface}`,
        ).toBeGreaterThanOrEqual(4.5);
      }
    },
  );

  it("accent-ink on accent meets AA", () => {
    expect(contrast(t["accent-ink"]!, t["accent"]!)).toBeGreaterThanOrEqual(
      4.5,
    );
  });

  it("faint text is at least 3:1 (decorative and placeholder use only)", () => {
    expect(contrast(t["text-faint"]!, t["bg"]!)).toBeGreaterThanOrEqual(3);
  });
});
