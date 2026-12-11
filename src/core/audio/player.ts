// Streaming playback queue on an AudioContext: chunks are scheduled back to back as they arrive,
// playback starts at the first chunk. Pause/resume use AudioContext.suspend()/resume(), which
// freezes currentTime so the schedule stays intact.

export interface SourceLike {
  buffer: unknown;
  onended: (() => void) | null;
  connect(node: unknown): unknown;
  start(when?: number): void;
  stop(): void;
}
export interface AudioContextLike {
  readonly currentTime: number;
  readonly destination: unknown;
  readonly state: string;
  resume(): Promise<void>;
  suspend(): Promise<void>;
  close(): Promise<void>;
  createBuffer(
    channels: number,
    length: number,
    sampleRate: number,
  ): { copyToChannel(data: Float32Array, ch: number): void; duration: number };
  createBufferSource(): SourceLike;
  createAnalyser(): unknown;
}

export interface QueuedChunk {
  audio: Float32Array;
  sampleRate: number;
  /** Index of the chunk in the request, reported back through onChunkStart. */
  index?: number;
}

export type PlayerState = "idle" | "playing" | "paused" | "ended";

interface Entry {
  start: number; // seconds from the origin
  end: number;
  index: number | undefined;
  source: SourceLike;
}

export interface PlayerEvents {
  onState?: (s: PlayerState) => void;
  /** A queued chunk has just started playing. */
  onChunkStart?: (index: number | undefined) => void;
}

export class StreamingPlayer {
  readonly analyser: unknown;
  private readonly ctx: AudioContextLike;
  private entries: Entry[] = [];
  private origin = 0;
  private nextAt = 0; // context time at which the next chunk starts
  private _state: PlayerState = "idle";
  private finished = false;
  private timers: ReturnType<typeof setTimeout>[] = [];

  constructor(
    ctx: AudioContextLike = new AudioContext() as unknown as AudioContextLike,
    private readonly events: PlayerEvents = {},
  ) {
    this.ctx = ctx;
    this.analyser = ctx.createAnalyser();
    (this.analyser as { connect(n: unknown): void }).connect(ctx.destination);
  }

  get state(): PlayerState {
    return this._state;
  }

  /** Seconds of audio scheduled so far. */
  get duration(): number {
    const last = this.entries[this.entries.length - 1];
    return last ? last.end : 0;
  }

  /** Seconds played so far. */
  get position(): number {
    if (this._state === "idle") return 0;
    return Math.min(
      this.duration,
      Math.max(0, this.ctx.currentTime - this.origin),
    );
  }

  private set(state: PlayerState) {
    if (state === this._state) return;
    this._state = state;
    this.events.onState?.(state);
  }

  /** Add a chunk; it plays right after the previous one. Starts playback on the first chunk. */
  enqueue(chunk: QueuedChunk): void {
    if (this.finished) this.finished = false; // more audio arrived after finish(): keep going
    const buf = this.ctx.createBuffer(1, chunk.audio.length, chunk.sampleRate);
    buf.copyToChannel(chunk.audio, 0);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.connect(this.analyser);

    const now = this.ctx.currentTime;
    if (this.entries.length === 0) {
      this.origin = now + 0.02;
      this.nextAt = this.origin;
    } else if (this.nextAt < now) {
      this.nextAt = now; // underrun: the next chunk arrived late, play it as soon as possible
    }
    const when = this.nextAt;
    const entry: Entry = {
      start: when - this.origin,
      end: when - this.origin + buf.duration,
      index: chunk.index,
      source: src,
    };
    this.entries.push(entry);
    this.nextAt = when + buf.duration;

    src.onended = () => {
      if (this.entries[this.entries.length - 1] === entry && this.finished)
        this.set("ended");
    };
    src.start(when);
    if (this._state === "idle" || this._state === "ended") {
      this.set("playing");
      void this.ctx.resume();
    }
    // Report the chunk start at its scheduled time.
    const delay = Math.max(0, (when - now) * 1000);
    this.timers.push(
      setTimeout(() => this.events.onChunkStart?.(chunk.index), delay),
    );
  }

  /** No more chunks will arrive; the state becomes "ended" when the last one finishes. */
  finish(): void {
    this.finished = true;
    if (this.entries.length === 0) this.set("ended");
    // The last chunk may already have ended before generation finished (slow engine).
    else if (this._state === "playing" && this.ctx.currentTime >= this.nextAt)
      this.set("ended");
  }

  async pause(): Promise<void> {
    if (this._state !== "playing") return;
    await this.ctx.suspend();
    this.set("paused");
  }
  async resume(): Promise<void> {
    if (this._state !== "paused") return;
    await this.ctx.resume();
    this.set("playing");
  }

  /** Stop everything and clear the queue. */
  stop(): void {
    this.timers.forEach(clearTimeout);
    this.timers = [];
    for (const e of this.entries) {
      e.source.onended = null;
      try {
        e.source.stop();
      } catch {
        /* already stopped */
      }
    }
    this.entries = [];
    this.nextAt = 0;
    this.finished = false;
    this.set("idle");
    if (this.ctx.state === "suspended") void this.ctx.resume();
  }

  async close(): Promise<void> {
    this.stop();
    await this.ctx.close();
  }

  /** Index of the chunk playing at `position` (or the last one when past the end). */
  indexAt(position = this.position): number | undefined {
    for (const e of this.entries)
      if (position >= e.start && position < e.end) return e.index;
    return this.entries[this.entries.length - 1]?.index;
  }
}
