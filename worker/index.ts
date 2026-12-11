// The site's Worker. /models/* serves files from the R2 bucket (same origin, so no CORS and no
// extra domain is needed for the preview). /api/ingest copies pinned model files into the bucket
// once; it only accepts keys in ingest-manifest.ts and rejects anything whose size or SHA-256
// differs. Votes and run reports arrive in step 11.
import { INGEST } from "./ingest-manifest";

interface Env {
  MODELS: R2Bucket;
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

async function ingest(env: Env, key: string): Promise<Response> {
  const f = INGEST.find((x) => x.key === key);
  if (!f) return json({ error: "unknown_key" }, 400);
  const have = await env.MODELS.head(f.key);
  if (have && have.size === f.bytes) return json({ key, status: "exists" });

  const res = await fetch(f.url);
  if (!res.ok || !res.body)
    return json({ error: "source_failed", status: res.status }, 502);
  // R2 checks the SHA-256 itself and refuses the object when it differs; FixedLengthStream makes
  // the size exact. No second pass over the data is needed.
  const fixed = new FixedLengthStream(f.bytes);
  const piped = res.body.pipeTo(fixed.writable);
  const stored = env.MODELS.put(f.key, fixed.readable, {
    httpMetadata: {
      contentType: f.key.endsWith(".wasm")
        ? "application/wasm"
        : f.key.endsWith(".mjs")
          ? "text/javascript"
          : "application/octet-stream",
    },
    sha256: f.sha256,
  });
  try {
    await Promise.all([piped, stored]);
  } catch (e) {
    await env.MODELS.delete(f.key);
    return json({ error: "store_failed", detail: String(e) }, 502);
  }
  return json({ key, status: "stored", bytes: f.bytes });
}

async function serveModel(
  env: Env,
  req: Request,
  key: string,
): Promise<Response> {
  const range = req.headers.get("range");
  const obj = await env.MODELS.get(key, range ? { range: req.headers } : {});
  if (!obj) return new Response("Not found", { status: 404 });
  const h = new Headers();
  obj.writeHttpMetadata(h);
  h.set("etag", obj.httpEtag);
  h.set("cache-control", "public, max-age=31536000, immutable");
  h.set("accept-ranges", "bytes");
  const body = "body" in obj ? obj.body : null;
  if (range && obj.range && "offset" in obj.range) {
    const { offset, length } = obj.range as { offset: number; length: number };
    h.set(
      "content-range",
      `bytes ${offset}-${offset + length - 1}/${obj.size}`,
    );
    return new Response(body, { status: 206, headers: h });
  }
  h.set("content-length", String(obj.size));
  return new Response(req.method === "HEAD" ? null : body, { headers: h });
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    if (
      url.pathname.startsWith("/models/") &&
      (req.method === "GET" || req.method === "HEAD")
    )
      return serveModel(
        env,
        req,
        decodeURIComponent(url.pathname.slice("/models/".length)),
      );
    if (url.pathname === "/api/ingest" && req.method === "POST")
      return ingest(env, url.searchParams.get("key") ?? "");
    return json({ error: "not_implemented" }, 501);
  },
};
