// Real Supertonic 3 in a real browser (WASM). Needs the pinned files in .models/ (see
// scripts/fetch-models.ts); skipped where they are absent. The /models/ requests are answered
// from those files, so the test checks the engine, not the hosting.
import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { expect, test } from "@playwright/test";

const ROOT = ".models/supertonic-3";
const ORT = "node_modules/onnxruntime-web/dist";
const REV = "3cadd1ee6394adea1bd021217a0e650ede09a323";
test.skip(
  !existsSync(`${ROOT}/onnx/vocoder.onnx`),
  "model files not downloaded",
);
test.setTimeout(300_000);

let server: Server;
let port = 0;
test.beforeAll(async () => {
  server = createServer((req, res) => {
    const file = decodeURIComponent((req.url ?? "").slice(1));
    const ok =
      /^(\.models|node_modules\/onnxruntime-web\/dist)\//.test(file) &&
      !file.includes("..") &&
      existsSync(file);
    const type = file.endsWith(".wasm")
      ? "application/wasm"
      : file.endsWith(".mjs")
        ? "text/javascript"
        : "application/octet-stream";
    if (!ok)
      return void res
        .writeHead(404, { "access-control-allow-origin": "*" })
        .end();
    res.writeHead(200, {
      "content-type": type,
      "content-length": statSync(file).size,
      "access-control-allow-origin": "*",
    });
    createReadStream(file).pipe(res);
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  port = (server.address() as AddressInfo).port;
});
test.afterAll(() => void server?.close());

const TEXT =
  "Hello from the test. Nothing in this sentence should ever leave the browser.";

test("speaks on WASM and no request carries the text", async ({ page }) => {
  const seen: { url: string; body: string | null; method: string }[] = [];
  page.on("request", (r) =>
    seen.push({ url: r.url(), body: r.postData(), method: r.method() }),
  );
  // Playwright cannot fulfil a 256 MB body through its protocol, so a local file server answers.
  await page.route("**/models/**", (route) => {
    const path = new URL(route.request().url()).pathname.replace(
      "/models/",
      "",
    );
    const file = path.startsWith("runtime/ort-1.31.1/")
      ? `${ORT}/${path.split("/").pop()}`
      : `${ROOT}/${path.replace(`supertonic-3/${REV}/`, "")}`;
    return route.continue({ url: `http://127.0.0.1:${port}/${file}` });
  });
  await page.goto("/_dev/engine/");
  const r = await page.evaluate(
    (text) =>
      (
        window as unknown as {
          runSupertonic(o: unknown): Promise<Record<string, unknown>>;
        }
      ).runSupertonic({
        device: "wasm",
        text,
        settings: { steps: 3, speed: 1, language: "en" },
      }),
    TEXT,
  );
  console.log(JSON.stringify({ ...r, check: undefined }));
  expect(r["load"]).toMatchObject({ ok: true, device: "wasm" });
  expect(r["sampleRate"]).toBe(44100);
  expect((r["check"] as { ok: boolean }).ok).toBe(true);
  expect(r["audioSec"] as number).toBeGreaterThan(2);

  const origin = new URL(page.url()).origin;
  for (const q of seen) {
    expect(
      q.url.startsWith(origin) ||
        q.url.startsWith("blob:") ||
        q.url.startsWith("data:"),
    ).toBe(true);
    expect(decodeURIComponent(q.url)).not.toContain("Nothing in this sentence");
    expect(q.method === "GET" || q.method === "HEAD").toBe(true);
    expect(q.body ?? "").not.toContain("Nothing in this sentence");
  }
});
