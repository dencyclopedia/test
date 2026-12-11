import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = join(import.meta.dirname, "..", "..", "src");
const ALLOWED = new Set(["site.config.ts"]);
const FORBIDDEN = [/opentts/i];

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

describe("brand and domain live only in src/site.config.ts", () => {
  it("has no brand or domain literal elsewhere in src/", () => {
    const offenders = walk(SRC)
      .filter((f) => !ALLOWED.has(relative(SRC, f)))
      .filter((f) => FORBIDDEN.some((re) => re.test(readFileSync(f, "utf8"))))
      .map((f) => relative(SRC, f));
    expect(offenders).toEqual([]);
  });
});
