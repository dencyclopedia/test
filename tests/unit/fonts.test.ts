import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const dir = join(import.meta.dirname, "../../public/fonts");
const css = readFileSync(
  join(import.meta.dirname, "../../src/styles/fonts.css"),
  "utf8",
);

describe("self-hosted fonts", () => {
  const files = readdirSync(dir).filter((f) => f.endsWith(".woff2"));

  it("Latin files total at most 90 KB", () => {
    const total = files
      .filter((f) => !f.includes("-ext"))
      .reduce((sum, f) => sum + statSync(join(dir, f)).size, 0);
    expect(total).toBeLessThanOrEqual(90 * 1024);
  });

  it("every woff2 is referenced by fonts.css and every referenced file exists", () => {
    const referenced = [...css.matchAll(/url\("\/fonts\/([^"]+)"\)/g)].map(
      (m) => m[1]!,
    );
    expect(referenced.sort()).toEqual([...files].sort());
    referenced.forEach((f) => expect(existsSync(join(dir, f))).toBe(true));
  });

  it("ships an OFL license file for each family", () => {
    for (const f of [
      "OFL-Geist.txt",
      "OFL-Geist-Mono.txt",
      "OFL-Instrument-Serif.txt",
    ]) {
      expect(readFileSync(join(dir, f), "utf8")).toContain(
        "SIL OPEN FONT LICENSE",
      );
    }
  });

  it("uses font-display: swap everywhere", () => {
    const faces = css
      .match(/@font-face[^}]+}/g)!
      .filter((f) => f.includes("woff2"));
    faces.forEach((f) => expect(f).toContain("font-display: swap"));
  });
});
