// Model weight storage on Cache Storage, with progress, integrity checks, quota handling and a
// manager API (list / remove / clear / usage). Everything the browser provides is injected so the
// logic is testable without a browser.

import { SITE_NAME } from "../site.config";

export interface CacheLike {
  match(request: string): Promise<Response | undefined>;
  put(request: string, response: Response): Promise<void>;
  delete(request: string): Promise<boolean>;
  keys(): Promise<readonly { url: string }[]>;
}
export interface CacheStorageLike {
  open(name: string): Promise<CacheLike>;
}
export interface StorageEstimateLike {
  estimate(): Promise<{ usage?: number; quota?: number }>;
  persist?(): Promise<boolean>;
}

export class IntegrityError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "IntegrityError";
  }
}
export class StorageQuotaError extends Error {
  constructor(message = "Not enough browser storage to keep this model") {
    super(message);
    this.name = "StorageQuotaError";
  }
}

export interface FetchModelOptions {
  /** Expected size; also the progress total when the server sends no Content-Length. */
  bytes?: number;
  /** Expected SHA-256 (hex). */
  sha256?: string;
  onProgress?: (loaded: number, total: number) => void;
  signal?: AbortSignal;
}
export interface FetchModelResult {
  data: ArrayBuffer;
  /** true when the bytes came from Cache Storage without a download. */
  fromCache: boolean;
  /** false when the browser refused to store it (quota): it works this session only. */
  cached: boolean;
}

export interface CachedModel {
  url: string;
  bytes: number;
}

export interface ModelStoreDeps {
  cacheName?: string;
  caches?: CacheStorageLike;
  fetch?: typeof fetch;
  storage?: StorageEstimateLike;
}

const isQuotaError = (e: unknown) =>
  e instanceof Error &&
  (e.name === "QuotaExceededError" || /quota/i.test(e.message));

export async function sha256Hex(data: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export class ModelStore {
  private readonly cacheName: string;
  private readonly deps: ModelStoreDeps;

  constructor(deps: ModelStoreDeps = {}) {
    this.cacheName = deps.cacheName ?? `${SITE_NAME.toLowerCase()}-models-v1`;
    this.deps = deps;
  }

  private async cache(): Promise<CacheLike> {
    const cs =
      this.deps.caches ??
      (globalThis.caches as unknown as CacheStorageLike | undefined);
    if (!cs) throw new Error("Cache Storage is not available in this browser");
    return cs.open(this.cacheName);
  }

  async has(url: string): Promise<boolean> {
    try {
      return (await (await this.cache()).match(url)) !== undefined;
    } catch {
      return false;
    }
  }

  /** Return the model bytes from the cache, or download, verify and cache them. */
  async fetchModel(
    url: string,
    opts: FetchModelOptions = {},
  ): Promise<FetchModelResult> {
    const { bytes, sha256, onProgress, signal } = opts;
    let cache: CacheLike | null;
    try {
      cache = await this.cache();
      const hit = await cache.match(url);
      if (hit) {
        const data = await hit.arrayBuffer();
        if (bytes === undefined || data.byteLength === bytes) {
          onProgress?.(data.byteLength, data.byteLength);
          return { data, fromCache: true, cached: true };
        }
        await cache.delete(url); // stale or truncated: download again
      }
    } catch {
      cache = null; // no Cache Storage (private mode, old browser): download without caching
    }

    const doFetch = this.deps.fetch ?? fetch;
    const res = await doFetch(url, signal ? { signal } : {});
    if (!res.ok) throw new Error(`Download failed: HTTP ${res.status}`);
    const total = Number(res.headers.get("content-length")) || bytes || 0;
    const data = await readWithProgress(res, total, onProgress, signal);

    if (bytes !== undefined && data.byteLength !== bytes) {
      throw new IntegrityError(
        `Size mismatch: expected ${bytes} bytes, got ${data.byteLength}`,
      );
    }
    if (sha256 && (await sha256Hex(data)) !== sha256.toLowerCase()) {
      throw new IntegrityError(
        "Checksum mismatch: the downloaded file is not the expected model",
      );
    }

    let cached = false;
    if (cache) {
      try {
        await cache.put(
          url,
          new Response(data, {
            headers: { "content-length": String(data.byteLength) },
          }),
        );
        cached = true;
      } catch (e) {
        if (!isQuotaError(e)) throw e;
        // Quota: keep working in memory, tell the caller so the UI can explain.
      }
    }
    return { data, fromCache: false, cached };
  }

  /** What is stored, with sizes. */
  async list(): Promise<CachedModel[]> {
    const cache = await this.cache();
    const out: CachedModel[] = [];
    for (const req of await cache.keys()) {
      const res = await cache.match(req.url);
      if (res)
        out.push({ url: req.url, bytes: (await res.arrayBuffer()).byteLength });
    }
    return out;
  }

  async remove(url: string): Promise<boolean> {
    return (await this.cache()).delete(url);
  }

  async clear(): Promise<void> {
    const cache = await this.cache();
    for (const req of await cache.keys()) await cache.delete(req.url);
  }

  /** Browser storage use and quota (null when the browser cannot say). */
  async usage(): Promise<{ used: number; quota: number } | null> {
    const s =
      this.deps.storage ??
      (typeof navigator !== "undefined" ? navigator.storage : undefined);
    if (!s?.estimate) return null;
    const { usage = 0, quota = 0 } = await s.estimate();
    return { used: usage, quota };
  }

  /** Ask the browser not to evict cached models (best effort; call after a user action). */
  async requestPersistence(): Promise<boolean> {
    const s =
      this.deps.storage ??
      (typeof navigator !== "undefined" ? navigator.storage : undefined);
    return (await s?.persist?.()) ?? false;
  }
}

async function readWithProgress(
  res: Response,
  total: number,
  onProgress: FetchModelOptions["onProgress"],
  signal?: AbortSignal,
): Promise<ArrayBuffer> {
  if (!res.body) {
    const data = await res.arrayBuffer();
    onProgress?.(data.byteLength, data.byteLength);
    return data;
  }
  const reader = res.body.getReader();
  const parts: Uint8Array[] = [];
  let loaded = 0;
  for (;;) {
    if (signal?.aborted) {
      await reader.cancel();
      throw new DOMException("Download cancelled", "AbortError");
    }
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    loaded += value.length;
    onProgress?.(loaded, Math.max(total, loaded));
  }
  const out = new Uint8Array(loaded);
  let pos = 0;
  for (const p of parts) {
    out.set(p, pos);
    pos += p.length;
  }
  onProgress?.(loaded, loaded);
  return out.buffer;
}
