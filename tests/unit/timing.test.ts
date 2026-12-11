import { describe, expect, it } from "vitest";
import {
  buildTimeline,
  chunkAt,
  chunkForOffset,
  countSyllables,
  emptyTimeline,
  estimateWordTimings,
  pauseWeight,
  splitWords,
  timingsFor,
  wordIndexAt,
} from "../../src/core/timing";

describe("syllables", () => {
  it.each([
    ["cat", 1],
    ["hello", 2],
    ["water", 2],
    ["beautiful", 3],
    ["make", 1], // silent e
    ["table", 2], // "le" is a syllable
    ["the", 1],
    ["I", 1],
    ["extraordinary", 5],
    ["rhythm", 1],
  ])("%s has about %i syllables", (word, n) =>
    expect(countSyllables(word)).toBe(n),
  );
  it("ignores punctuation, never returns 0 for a word, and 0 for none", () => {
    expect(countSyllables("hello,")).toBe(2);
    expect(countSyllables("--")).toBe(0);
    expect(countSyllables("")).toBe(0);
    expect(countSyllables("shh")).toBe(1);
  });
  it("counts one per character for CJK", () =>
    expect(countSyllables("你好吗")).toBe(3));
});

describe("pauses", () => {
  it("sentence end > semicolon > comma > nothing; closers are ignored", () => {
    expect(pauseWeight("end.")).toBeGreaterThan(pauseWeight("end;"));
    expect(pauseWeight("end;")).toBeGreaterThan(pauseWeight("end,"));
    expect(pauseWeight("end,")).toBeGreaterThan(pauseWeight("end"));
    expect(pauseWeight('end."')).toBe(pauseWeight("end."));
  });
});

describe("words and estimates", () => {
  it("splits with offsets", () => {
    expect(splitWords("Hi  there,\nyou", 10)).toEqual([
      { text: "Hi", start: 10, end: 12 },
      { text: "there,", start: 14, end: 20 },
      { text: "you", start: 21, end: 24 },
    ]);
  });

  it("covers the whole duration, in order, without gaps or overlap", () => {
    const t = estimateWordTimings(
      "The quick brown fox jumped over it.",
      100,
      3,
    );
    expect(t[0]!.t0).toBe(0);
    expect(t[t.length - 1]!.t1).toBe(3);
    for (let i = 1; i < t.length; i++) {
      expect(t[i]!.t0).toBeCloseTo(t[i - 1]!.t1, 9);
      expect(t[i]!.start).toBeGreaterThan(t[i - 1]!.end - 1);
    }
    expect(t[0]!.start).toBe(100);
  });

  it("longer words get more time than short ones", () => {
    const t = estimateWordTimings("a extraordinarily", 0, 2);
    expect(t[1]!.t1 - t[1]!.t0).toBeGreaterThan(t[0]!.t1 - t[0]!.t0);
  });

  it("a word before a full stop gets a longer share than the same word without one", () => {
    const withStop = estimateWordTimings("go. go", 0, 2);
    expect(withStop[0]!.t1 - withStop[0]!.t0).toBeGreaterThan(
      withStop[1]!.t1 - withStop[1]!.t0,
    );
  });

  it("empty text or zero duration gives nothing", () => {
    expect(estimateWordTimings("   ", 0, 2)).toEqual([]);
    expect(estimateWordTimings("hi", 0, 0)).toEqual([]);
  });
});

describe("engine-provided timings", () => {
  const chunk = {
    index: 0,
    start: 0,
    end: 11,
    text: "hello world",
    duration: 1,
  };
  it("are used when they are sane", () => {
    const words = [
      { start: 0, end: 5, t0: 0, t1: 0.3 },
      { start: 6, end: 11, t0: 0.3, t1: 1 },
    ];
    expect(timingsFor({ ...chunk, words })).toEqual(words);
  });
  it.each([
    [
      "out of order",
      [
        { start: 6, end: 11, t0: 0.5, t1: 1 },
        { start: 0, end: 5, t0: 0, t1: 0.4 },
      ],
    ],
    ["past the chunk's duration", [{ start: 0, end: 5, t0: 0, t1: 3 }]],
    ["outside the chunk's text", [{ start: 0, end: 50, t0: 0, t1: 1 }]],
    ["backwards in time", [{ start: 0, end: 5, t0: 0.5, t1: 0.2 }]],
  ])(
    "are ignored when %s, and the estimate is used instead",
    (_name, words) => {
      const t = timingsFor({ ...chunk, words });
      expect(t).toHaveLength(2);
      expect(t[1]!.t1).toBe(1);
    },
  );
});

describe("timeline", () => {
  const chunks = [
    { index: 0, start: 0, end: 12, text: "Hello there.", duration: 1 },
    { index: 1, start: 13, end: 26, text: "How are you?", duration: 2 },
  ];
  const tl = buildTimeline(chunks);

  it("lays chunks end to end", () => {
    expect(tl.chunks.map((c) => [c.t0, c.t1])).toEqual([
      [0, 1],
      [1, 3],
    ]);
    expect(tl.words.map((w) => w.chunk)).toEqual([0, 0, 1, 1, 1]);
    expect(tl.words[2]!.t0).toBe(1);
    expect(tl.words[tl.words.length - 1]!.t1).toBe(3);
  });

  it("finds the word at a position, and nothing before or after the audio", () => {
    expect(wordIndexAt(tl, 0)).toBe(0);
    expect(wordIndexAt(tl, 0.99)).toBe(1);
    expect(wordIndexAt(tl, 1.0)).toBe(2);
    expect(wordIndexAt(tl, 2.99)).toBe(4);
    expect(wordIndexAt(tl, 3)).toBe(-1);
    expect(wordIndexAt(tl, -1)).toBe(-1);
    expect(wordIndexAt(emptyTimeline, 0)).toBe(-1);
  });

  it("the highlighted word advances in order and ends at the last word", () => {
    const seen: number[] = [];
    for (let t = 0; t < 3; t += 0.05) {
      const i = wordIndexAt(tl, t);
      if (seen[seen.length - 1] !== i) seen.push(i);
    }
    expect(seen).toEqual([0, 1, 2, 3, 4]);
  });

  it("maps position and offsets to sentences", () => {
    expect(chunkAt(tl, 0.5)?.index).toBe(0);
    expect(chunkAt(tl, 1.5)?.index).toBe(1);
    expect(chunkAt(tl, 9)).toBeNull();
    expect(chunkForOffset(tl, 5)?.index).toBe(0);
    expect(chunkForOffset(tl, 20)?.index).toBe(1);
    expect(chunkForOffset(tl, 12)?.index).toBe(0); // between chunks: the one before
    expect(chunkForOffset(emptyTimeline, 3)).toBeNull();
  });
});
