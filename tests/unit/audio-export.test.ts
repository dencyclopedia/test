import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { encodeMp3 } from "../../src/core/audio/mp3";
import {
  decodeWav,
  encodeWav,
  floatToInt16,
  resample,
  stitch,
} from "../../src/core/audio/wav";

const sine = (hz: number, sec: number, rate: number) =>
  Float32Array.from(
    { length: Math.round(sec * rate) },
    (_, i) => 0.5 * Math.sin((2 * Math.PI * hz * i) / rate),
  );

describe("WAV writer", () => {
  it("writes a valid 16-bit mono header", () => {
    const wav = encodeWav(sine(440, 0.1, 24000), 24000);
    const v = new DataView(wav.buffer);
    expect(String.fromCharCode(...wav.subarray(0, 4))).toBe("RIFF");
    expect(String.fromCharCode(...wav.subarray(8, 16))).toBe("WAVEfmt ");
    expect(v.getUint16(20, true)).toBe(1); // PCM
    expect(v.getUint16(22, true)).toBe(1); // mono
    expect(v.getUint32(24, true)).toBe(24000);
    expect(v.getUint16(34, true)).toBe(16);
    expect(v.getUint32(40, true)).toBe(2400 * 2);
    expect(wav.length).toBe(44 + 2400 * 2);
  });

  it("round-trips through decode within 16-bit precision", () => {
    const src = sine(300, 0.2, 16000);
    const back = decodeWav(encodeWav(src, 16000));
    expect(back.sampleRate).toBe(16000);
    expect(back.audio.length).toBe(src.length);
    for (let i = 0; i < src.length; i += 97)
      expect(Math.abs(back.audio[i]! - src[i]!)).toBeLessThan(1 / 16000);
  });

  it("clamps out-of-range samples", () => {
    expect(Array.from(floatToInt16(Float32Array.of(2, -2, 0, 1, -1)))).toEqual([
      32767, -32768, 0, 32767, -32768,
    ]);
  });

  it("rejects non-WAV input", () => {
    expect(() => decodeWav(new Uint8Array(64))).toThrow(/Not a WAV/);
  });
});

describe("stitch", () => {
  it("inserts silence between chunks", () => {
    const a = sine(200, 0.1, 10000);
    const out = stitch(
      [
        { audio: a, sampleRate: 10000 },
        { audio: a, sampleRate: 10000 },
      ],
      { gapMs: 100 },
    );
    expect(out.sampleRate).toBe(10000);
    expect(out.audio.length).toBe(a.length * 2 + 1000);
    expect(
      out.audio.subarray(a.length, a.length + 1000).every((v) => v === 0),
    ).toBe(true);
  });

  it("crossfades (shorter than plain concatenation, no gap)", () => {
    const a = new Float32Array(1000).fill(1);
    const b = new Float32Array(1000).fill(1);
    const out = stitch(
      [
        { audio: a, sampleRate: 10000 },
        { audio: b, sampleRate: 10000 },
      ],
      { crossfadeMs: 20 },
    );
    expect(out.audio.length).toBe(2000 - 200);
    expect(out.audio[950]).toBeCloseTo(1, 5); // equal signals stay constant through the fade
  });

  it("resamples mixed rates to one", () => {
    const out = stitch(
      [
        { audio: sine(200, 0.1, 8000), sampleRate: 8000 },
        { audio: sine(200, 0.1, 16000), sampleRate: 16000 },
      ],
      { gapMs: 0, sampleRate: 16000 },
    );
    expect(out.sampleRate).toBe(16000);
    expect(out.audio.length).toBe(1600 + 1600);
  });

  it("handles no chunks", () => {
    expect(stitch([]).audio).toHaveLength(0);
  });

  it("resample keeps length proportional", () => {
    expect(resample(new Float32Array(100), 8000, 16000)).toHaveLength(200);
    const same = new Float32Array(10);
    expect(resample(same, 8000, 8000)).toBe(same);
  });
});

const hasFfprobe = spawnSync("ffprobe", ["-version"]).status === 0;

describe("MP3 writer (LAME via wasm-media-encoders)", () => {
  it.skipIf(!hasFfprobe)(
    "encodes speech-rate audio to a decodable MP3 of the right duration",
    async () => {
      const mp3 = await encodeMp3(sine(220, 1.5, 24000), 24000);
      expect(mp3.length).toBeGreaterThan(1000);
      // MPEG frame sync: 11 set bits at the start (no ID3 tag expected from this encoder).
      expect(mp3[0]).toBe(0xff);
      expect(mp3[1]! & 0xe0).toBe(0xe0);

      const dir = mkdtempSync(join(tmpdir(), "mp3-"));
      const file = join(dir, "t.mp3");
      writeFileSync(file, mp3);
      const duration = Number(
        execFileSync("ffprobe", [
          "-v",
          "error",
          "-show_entries",
          "format=duration",
          "-of",
          "csv=p=0",
          file,
        ]).toString(),
      );
      expect(duration).toBeGreaterThan(1.4);
      expect(duration).toBeLessThan(1.7);
    },
  );

  it("accepts a sample rate LAME does not list by resampling", async () => {
    const mp3 = await encodeMp3(sine(220, 0.5, 20000), 20000);
    expect(mp3.length).toBeGreaterThan(200);
  });
});
