import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { decodeWav } from "../../src/core/audio/wav";
import { selfCheck } from "../../src/core/selfcheck";
import { synthesizeFake } from "../../src/engines/fake/adapter";

const RATE = 16000;
const seconds = (s: number) => Math.round(s * RATE);

// Deterministic white noise (LCG) so the test never flakes.
function noise(n: number, amp = 0.3): Float32Array {
  let x = 12345;
  return Float32Array.from({ length: n }, () => {
    x = (Math.imul(x, 1664525) + 1013904223) >>> 0;
    return ((x / 0xffffffff) * 2 - 1) * amp;
  });
}
const speech = decodeWav(
  new Uint8Array(
    readFileSync(new URL("../fixtures/speech-16k.wav", import.meta.url)),
  ),
);
const SPEECH_TEXT =
  "Hello there. The meeting starts at three thirty, and we have twelve items to review.";

describe("selfCheck", () => {
  it("accepts real speech (flite fixture, 4.8 s)", () => {
    expect(speech.sampleRate).toBe(16000);
    const r = selfCheck(speech.audio, speech.sampleRate, {
      chars: SPEECH_TEXT.length,
    });
    expect(r.reasons).toEqual([]);
    expect(r.ok).toBe(true);
    expect(r.metrics.flatness).toBeLessThan(0.2);
  });

  it("accepts the fake engine's tones", () => {
    const a = synthesizeFake("hello there how are you today", "fake-a");
    expect(selfCheck(a, 24000, { chars: 29 }).ok).toBe(true);
  });

  it("rejects silence", () => {
    expect(selfCheck(new Float32Array(seconds(2)), RATE).reasons).toContain(
      "silent",
    );
    expect(
      selfCheck(new Float32Array(seconds(2)).fill(0.0005), RATE).reasons,
    ).toContain("silent");
  });

  it("rejects empty audio", () => {
    expect(selfCheck(new Float32Array(0), RATE).reasons).toContain("empty");
  });

  it("rejects NaN and Infinity", () => {
    const a = noise(seconds(1));
    a[100] = NaN;
    expect(selfCheck(a, RATE).reasons).toContain("nan");
    const b = speech.audio.slice();
    b[5] = Infinity;
    expect(selfCheck(b, speech.sampleRate).reasons).toContain("nan");
  });

  it("rejects clipped audio", () => {
    const clipped = Float32Array.from(speech.audio, (v) =>
      Math.max(-1, Math.min(1, v * 80)),
    );
    const r = selfCheck(clipped, speech.sampleRate);
    expect(r.reasons).toContain("clipped");
    expect(r.metrics.clippedFraction).toBeGreaterThan(0.02);
  });

  it("rejects white noise", () => {
    const r = selfCheck(noise(seconds(3)), RATE);
    expect(r.reasons).toContain("noise");
    expect(r.metrics.flatness).toBeGreaterThan(0.3);
  });

  it("rejects truncated audio (far too short for the text)", () => {
    const short = speech.audio.slice(0, seconds(0.3));
    expect(
      selfCheck(short, speech.sampleRate, { chars: SPEECH_TEXT.length })
        .reasons,
    ).toContain("too-short");
  });

  it("rejects audio that is far too long for the text (loops, hallucination)", () => {
    const long = new Float32Array(seconds(60));
    for (let i = 0; i < long.length; i++)
      long[i] = speech.audio[i % speech.audio.length]!;
    expect(selfCheck(long, speech.sampleRate, { chars: 10 }).reasons).toContain(
      "too-long",
    );
  });

  it("skips the length check when the text length is unknown", () => {
    expect(
      selfCheck(speech.audio.slice(0, seconds(0.3)), speech.sampleRate).reasons,
    ).not.toContain("too-short");
  });
});
