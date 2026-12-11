// Word timing for the live word glow (docs/DESIGN.md §6.1). Engines that report word timings
// (`AudioChunk.words`) are used as they are; for the others the chunk's duration is distributed
// across its words, weighted by syllable count, with a little extra for punctuation pauses. It only
// has to look right, so nothing here claims to be a forced alignment.

/** A word's span in the request text and its time inside its chunk. */
export interface WordTiming {
  /** Character offsets into the request text (`text.slice(start, end)` is the word). */
  start: number;
  end: number;
  /** Seconds from the start of the chunk. */
  t0: number;
  t1: number;
}

/** A word on the playback timeline: absolute seconds from the first queued chunk. */
export interface TimelineWord extends WordTiming {
  chunk: number;
}

export interface ChunkSpan {
  index: number;
  start: number;
  end: number;
  t0: number;
  t1: number;
}

export interface Timeline {
  words: TimelineWord[];
  chunks: ChunkSpan[];
}

export const emptyTimeline: Timeline = { words: [], chunks: [] };

/** Rough syllable count: vowel groups, minus a silent final "e", at least 1. Fine for most Latin scripts. */
export function countSyllables(word: string): number {
  const w = word.toLowerCase().replace(/[^\p{L}]/gu, "");
  if (!w) return 0;
  if (!/[\p{L}]/u.test(w)) return 1;
  // Scripts without vowel letters (CJK): about one syllable per character.
  if (/[぀-ヿ㐀-鿿가-힯]/.test(w)) return w.length;
  let groups = (w.match(/[aeiouyàáâãäåæèéêëìíîïòóôõöøùúûüýœ]+/g) ?? []).length;
  if (groups > 1 && /[^aeiouy]e$/.test(w) && !/le$/.test(w)) groups--;
  return Math.max(1, groups);
}

/** Extra weight for the pause that follows a word, from its trailing punctuation. */
export function pauseWeight(word: string): number {
  if (/[.!?…。！？]["'”’)\]]*$/.test(word)) return 1.2;
  if (/[:;—–]["'”’)\]]*$/.test(word)) return 0.8;
  if (/[,、，]["'”’)\]]*$/.test(word)) return 0.5;
  return 0;
}

/** Split text into whitespace-separated words with offsets (offset is added to every position). */
export function splitWords(
  text: string,
  offset = 0,
): { text: string; start: number; end: number }[] {
  const out: { text: string; start: number; end: number }[] = [];
  const re = /\S+/gu;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)))
    out.push({
      text: m[0],
      start: offset + m.index,
      end: offset + m.index + m[0].length,
    });
  return out;
}

/**
 * Distribute `duration` seconds over the words of a chunk. `text` is the chunk's original text and
 * `offset` its position in the request text. Words made only of punctuation get no time of their own.
 */
export function estimateWordTimings(
  text: string,
  offset: number,
  duration: number,
): WordTiming[] {
  const words = splitWords(text, offset);
  if (words.length === 0 || duration <= 0) return [];
  const weights = words.map(
    (w) => Math.max(0.5, countSyllables(w.text)) + pauseWeight(w.text),
  );
  const total = weights.reduce((a, b) => a + b, 0);
  let t = 0;
  return words.map((w, i) => {
    const t0 = t;
    t += (weights[i]! / total) * duration;
    return {
      start: w.start,
      end: w.end,
      t0,
      t1: i === words.length - 1 ? duration : t,
    };
  });
}

export interface TimedChunk {
  index: number;
  /** Original-text offsets of the chunk. */
  start: number;
  end: number;
  text: string;
  /** Seconds of audio in the chunk. */
  duration: number;
  /** Timings from the engine, if it has them. */
  words?: readonly WordTiming[] | undefined;
}

/**
 * Words for one chunk: the engine's timings when they look sane, else the estimate. "Sane" means
 * inside the chunk and in order; anything else is ignored rather than trusted.
 */
export function timingsFor(chunk: TimedChunk): WordTiming[] {
  const given = chunk.words;
  if (given && given.length > 0) {
    let ok = true;
    let prev = -Infinity;
    for (const w of given) {
      if (!(
        w.t0 >= prev &&
        w.t1 >= w.t0 &&
        w.t1 <= chunk.duration + 0.05 &&
        w.start >= chunk.start &&
        w.end <= chunk.end &&
        w.end > w.start
      )) {
        ok = false;
        break;
      }
      prev = w.t0;
    }
    if (ok) return given.map((w) => ({ ...w }));
  }
  return estimateWordTimings(chunk.text, chunk.start, chunk.duration);
}

/** Lay chunks end to end (the player schedules them back to back) and merge their word timings. */
export function buildTimeline(chunks: readonly TimedChunk[]): Timeline {
  const words: TimelineWord[] = [];
  const spans: ChunkSpan[] = [];
  let at = 0;
  for (const c of chunks) {
    spans.push({
      index: c.index,
      start: c.start,
      end: c.end,
      t0: at,
      t1: at + c.duration,
    });
    for (const w of timingsFor(c))
      words.push({ ...w, t0: at + w.t0, t1: at + w.t1, chunk: c.index });
    at += c.duration;
  }
  return { words, chunks: spans };
}

/** Index of the word being spoken at `position` seconds, or -1 before the first word / after the last chunk. */
export function wordIndexAt(timeline: Timeline, position: number): number {
  const w = timeline.words;
  if (w.length === 0 || position < 0) return -1;
  const end = timeline.chunks[timeline.chunks.length - 1]?.t1 ?? 0;
  if (position >= end) return -1;
  let lo = 0;
  let hi = w.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (w[mid]!.t0 <= position) {
      found = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return found;
}

/** The chunk (sentence) playing at `position`, or null. */
export function chunkAt(
  timeline: Timeline,
  position: number,
): ChunkSpan | null {
  for (const c of timeline.chunks)
    if (position >= c.t0 && position < c.t1) return c;
  return null;
}

/** The chunk that contains a character offset, or the nearest one before it. */
export function chunkForOffset(
  timeline: Timeline,
  offset: number,
): ChunkSpan | null {
  let best: ChunkSpan | null = null;
  for (const c of timeline.chunks) {
    if (offset >= c.start && offset < c.end) return c;
    if (c.start <= offset) best = c;
  }
  return best;
}
