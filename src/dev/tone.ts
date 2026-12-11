/** A short 8 kHz mono 8-bit sine as a data URI, for the gallery's AudioPlayer demo. */
export function toneDataUri(seconds = 1, hz = 330): string {
  const rate = 8000;
  const n = Math.round(rate * seconds);
  const buf = Buffer.alloc(44 + n);
  buf.write("RIFF", 0);
  buf.writeUInt32LE(36 + n, 4);
  buf.write("WAVEfmt ", 8);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(rate, 24);
  buf.writeUInt32LE(rate, 28);
  buf.writeUInt16LE(1, 32);
  buf.writeUInt16LE(8, 34);
  buf.write("data", 36);
  buf.writeUInt32LE(n, 40);
  for (let i = 0; i < n; i++) {
    const env = Math.min(1, i / 400, (n - i) / 400);
    buf[44 + i] =
      128 + Math.round(60 * env * Math.sin((2 * Math.PI * hz * i) / rate));
  }
  return `data:audio/wav;base64,${buf.toString("base64")}`;
}
