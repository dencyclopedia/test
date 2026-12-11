import { describe, expect, it } from "vitest";
import {
  chunkText,
  prepareChunks,
  splitSentences,
} from "../../src/core/chunker";

describe("splitSentences", () => {
  it("splits on . ! ? and keeps exact offsets", () => {
    const text = "Hello there. How are you? Fine!";
    const s = splitSentences(text);
    expect(s.map((x) => x.text)).toEqual([
      "Hello there.",
      "How are you?",
      "Fine!",
    ]);
    for (const x of s) expect(text.slice(x.start, x.end)).toBe(x.text);
  });

  it("does not split on abbreviations, initials or decimals", () => {
    expect(
      splitSentences("Dr. Smith paid $3.50 to J. Doe, e.g. in cash.").map(
        (x) => x.text,
      ),
    ).toHaveLength(1);
    expect(
      splitSentences("It cost 3.5 million. Then it fell.").map((x) => x.text),
    ).toEqual(["It cost 3.5 million.", "Then it fell."]);
  });

  it("splits at line breaks (paragraphs)", () => {
    expect(
      splitSentences("First line\nSecond line\n\nThird").map((x) => x.text),
    ).toEqual(["First line", "Second line", "Third"]);
  });

  it("handles closing quotes and ellipses", () => {
    expect(
      splitSentences('He said "stop." Then left… Really?').map((x) => x.text),
    ).toEqual(['He said "stop."', "Then left…", "Really?"]);
  });

  it("splits CJK sentences without spaces", () => {
    expect(
      splitSentences("你好。今天天气很好！明天呢？").map((x) => x.text),
    ).toEqual(["你好。", "今天天气很好！", "明天呢？"]);
  });

  it("returns nothing for empty or whitespace-only text", () => {
    expect(splitSentences("")).toEqual([]);
    expect(splitSentences("  \n \n ")).toEqual([]);
  });
});

describe("chunkText", () => {
  it("merges short sentences up to the limit but not across paragraphs", () => {
    const text =
      "Hi. Yes. Okay then, we can start the meeting now.\nNew paragraph here.";
    const c = chunkText(text, { maxChars: 100, minChars: 20 });
    expect(c[0]!.text).toBe(
      "Hi. Yes. Okay then, we can start the meeting now.",
    );
    expect(c[1]!.text).toBe("New paragraph here.");
  });

  it("never exceeds maxChars and covers the text in order", () => {
    const text =
      Array.from(
        { length: 40 },
        (_, i) => `This is sentence number ${i}, which is of a moderate length`,
      ).join(". ") + ".";
    const c = chunkText(text, { maxChars: 120 });
    expect(c.length).toBeGreaterThan(5);
    let last = 0;
    for (const x of c) {
      expect(x.text.length).toBeLessThanOrEqual(120);
      expect(x.start).toBeGreaterThanOrEqual(last);
      expect(text.slice(x.start, x.end)).toBe(x.text);
      last = x.end;
    }
  });

  it("breaks an over-long sentence at commas, then spaces", () => {
    const text =
      "alpha beta gamma, delta epsilon zeta eta theta, iota kappa lambda mu nu xi omicron pi rho sigma tau";
    const c = chunkText(text, { maxChars: 40, minChars: 0 });
    expect(c.every((x) => x.text.length <= 40)).toBe(true);
    expect(c[0]!.text.endsWith(",")).toBe(true);
    expect(
      c
        .map((x) => x.text)
        .join(" ")
        .replace(/\s+/g, " "),
    ).toBe(text);
  });

  it("hard-cuts text with no break points (CJK, long tokens)", () => {
    const c = chunkText("a".repeat(250), { maxChars: 100 });
    expect(c.map((x) => x.text.length)).toEqual([100, 100, 50]);
  });

  it("is lossless for a typical paragraph", () => {
    const text =
      "The quick brown fox jumps over the lazy dog. Mr. Jones arrived at 3.30 p.m. and left at 5! Why? Nobody knows.";
    const joined = chunkText(text, { maxChars: 60 })
      .map((c) => c.text)
      .join(" ");
    expect(joined).toBe(text);
  });
});

describe("prepareChunks", () => {
  it("adds index, total and the normalized spoken text", () => {
    const out = prepareChunks(
      "It costs $5. Come at 3 pm.",
      (t) => t.toUpperCase(),
      { minChars: 0 },
    );
    expect(out).toHaveLength(2);
    expect(out.map((c) => [c.index, c.total])).toEqual([
      [0, 2],
      [1, 2],
    ]);
    expect(out[0]!.spoken).toBe("IT COSTS $5.");
    expect(out[0]!.text).toBe("It costs $5.");
  });
});
