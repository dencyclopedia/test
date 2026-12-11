import { describe, expect, it } from "vitest";
import {
  IntegrityError,
  ModelStore,
  sha256Hex,
  type CacheLike,
  type CacheStorageLike,
} from "../../src/core/storage";

class MemCache implements CacheLike {
  store = new Map<string, Response>();
  putError: Error | null = null;
  async match(u: string) {
    return this.store.get(u)?.clone();
  }
  async put(u: string, r: Response) {
    if (this.putError) throw this.putError;
    this.store.set(u, r);
  }
  async delete(u: string) {
    return this.store.delete(u);
  }
  async keys() {
    return [...this.store.keys()].map((url) => ({ url }));
  }
}
const mem = (
  cache = new MemCache(),
): CacheStorageLike & { cache: MemCache } => ({
  open: async () => cache,
  cache,
});

const bytes = Uint8Array.from({ length: 5000 }, (_, i) => i % 251);
const mockFetch = (
  counter = { n: 0 },
  body: Uint8Array = bytes,
  status = 200,
) =>
  (async () => {
    counter.n++;
    // Stream in 1000-byte pieces so progress is reported several times.
    const stream = new ReadableStream<Uint8Array>({
      start(c) {
        for (let i = 0; i < body.length; i += 1000)
          c.enqueue(body.slice(i, i + 1000));
        c.close();
      },
    });
    return new Response(stream, {
      status,
      headers: { "content-length": String(body.length) },
    });
  }) as unknown as typeof fetch;

describe("ModelStore", () => {
  it("downloads with monotonic progress, verifies, caches, then serves from cache", async () => {
    const caches = mem();
    const counter = { n: 0 };
    const store = new ModelStore({ caches, fetch: mockFetch(counter) });
    const sha = await sha256Hex(bytes.buffer.slice(0) as ArrayBuffer);
    const calls: [number, number][] = [];
    const first = await store.fetchModel("https://m/x.onnx", {
      bytes: 5000,
      sha256: sha,
      onProgress: (l, t) => calls.push([l, t]),
    });
    expect(first).toMatchObject({ fromCache: false, cached: true });
    expect(first.data.byteLength).toBe(5000);
    expect(calls.length).toBeGreaterThanOrEqual(5);
    for (let i = 1; i < calls.length; i++)
      expect(calls[i]![0]).toBeGreaterThanOrEqual(calls[i - 1]![0]);
    expect(calls[calls.length - 1]).toEqual([5000, 5000]);

    const second = await store.fetchModel("https://m/x.onnx", {
      bytes: 5000,
      sha256: sha,
    });
    expect(second.fromCache).toBe(true);
    expect(counter.n).toBe(1);
    expect(await store.has("https://m/x.onnx")).toBe(true);
  });

  it("rejects a checksum mismatch and does not cache it", async () => {
    const caches = mem();
    const store = new ModelStore({ caches, fetch: mockFetch() });
    await expect(
      store.fetchModel("https://m/x", { sha256: "0".repeat(64) }),
    ).rejects.toBeInstanceOf(IntegrityError);
    expect(caches.cache.store.size).toBe(0);
  });

  it("rejects a size mismatch", async () => {
    const store = new ModelStore({ caches: mem(), fetch: mockFetch() });
    await expect(
      store.fetchModel("https://m/x", { bytes: 4999 }),
    ).rejects.toThrow(/Size mismatch/);
  });

  it("re-downloads a cached entry whose size is wrong (truncated)", async () => {
    const caches = mem();
    caches.cache.store.set("https://m/x", new Response(new Uint8Array(10)));
    const counter = { n: 0 };
    const store = new ModelStore({ caches, fetch: mockFetch(counter) });
    const r = await store.fetchModel("https://m/x", { bytes: 5000 });
    expect(r.fromCache).toBe(false);
    expect(counter.n).toBe(1);
  });

  it("keeps working in memory when the quota is exceeded", async () => {
    const caches = mem();
    caches.cache.putError = Object.assign(new Error("full"), {
      name: "QuotaExceededError",
    });
    const r = await new ModelStore({ caches, fetch: mockFetch() }).fetchModel(
      "https://m/x",
    );
    expect(r).toMatchObject({ cached: false, fromCache: false });
    expect(r.data.byteLength).toBe(5000);
  });

  it("still downloads when Cache Storage is unavailable", async () => {
    const store = new ModelStore({
      caches: { open: async () => Promise.reject(new Error("no cache")) },
      fetch: mockFetch(),
    });
    const r = await store.fetchModel("https://m/x");
    expect(r).toMatchObject({ cached: false });
  });

  it("fails on HTTP errors", async () => {
    const store = new ModelStore({
      caches: mem(),
      fetch: mockFetch({ n: 0 }, bytes, 404),
    });
    await expect(store.fetchModel("https://m/x")).rejects.toThrow(/HTTP 404/);
  });

  it("stops when aborted mid-download", async () => {
    const ac = new AbortController();
    const store = new ModelStore({ caches: mem(), fetch: mockFetch() });
    await expect(
      store.fetchModel("https://m/x", {
        signal: ac.signal,
        onProgress: (l) => l >= 2000 && ac.abort(),
      }),
    ).rejects.toThrow(/cancelled/i);
  });

  it("lists, removes and clears with sizes (the manager API)", async () => {
    const caches = mem();
    const store = new ModelStore({ caches, fetch: mockFetch() });
    await store.fetchModel("https://m/a");
    await store.fetchModel("https://m/b");
    expect((await store.list()).map((m) => [m.url, m.bytes])).toEqual([
      ["https://m/a", 5000],
      ["https://m/b", 5000],
    ]);
    expect(await store.remove("https://m/a")).toBe(true);
    expect(await store.has("https://m/a")).toBe(false);
    await store.clear();
    expect(await store.list()).toEqual([]);
  });

  it("reports usage and persistence from the storage manager", async () => {
    const store = new ModelStore({
      caches: mem(),
      storage: {
        estimate: async () => ({ usage: 10, quota: 100 }),
        persist: async () => true,
      },
    });
    expect(await store.usage()).toEqual({ used: 10, quota: 100 });
    expect(await store.requestPersistence()).toBe(true);
  });
});
