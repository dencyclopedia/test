// Renders the Voice Field posters (docs/DESIGN.md §5.2): one still frame per theme from the dev
// field page in headless Chromium, written as transparent WebP (needs ffmpeg for the encoding).
// Usage: pnpm build && node scripts/make-posters.ts
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "@playwright/test";

const PORT = 4399;
const OUT = new URL("../src/visual/poster/", import.meta.url).pathname;
const chromePath = "/opt/pw-browsers/chromium";

const server = spawn(
  "pnpm",
  ["exec", "astro", "preview", "--port", String(PORT), "--ignore-lock"],
  { stdio: "ignore" },
);
try {
  for (let i = 0; i < 50; i++) {
    try {
      if ((await fetch(`http://localhost:${PORT}/`)).ok) break;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  const browser = await chromium.launch({
    ...(existsSync(chromePath) ? { executablePath: chromePath } : {}),
    args: [
      "--use-gl=angle",
      "--use-angle=swiftshader",
      "--enable-unsafe-swiftshader",
      "--ignore-gpu-blocklist",
    ],
  });
  const dir = mkdtempSync(join(tmpdir(), "posters-"));
  for (const theme of ["dark", "light"] as const) {
    const page = await browser.newPage({
      viewport: { width: 640, height: 320 },
      colorScheme: theme,
      deviceScaleFactor: 1,
    });
    await page.goto(
      `http://localhost:${PORT}/_dev/field/?renderer=webgl&preset=hero&still=7`,
    );
    await page.addStyleTag({
      content:
        "html,body{background:transparent!important}.site-header,.site-footer,footer{display:none!important}",
    });
    await page.waitForSelector('[data-still="ready"]', { timeout: 20_000 });
    await page.addStyleTag({
      content:
        ".voice-field{height:320px!important;width:640px!important;border-radius:0!important}",
    });
    await page.waitForTimeout(300);
    const png = join(dir, `${theme}.png`);
    writeFileSync(
      png,
      await page.locator(".voice-field").screenshot({ omitBackground: true }),
    );
    const out = join(OUT, `voice-field-${theme}.webp`);
    const r = spawnSync("ffmpeg", [
      "-loglevel",
      "error",
      "-y",
      "-i",
      png,
      "-c:v",
      "libwebp",
      "-quality",
      "70",
      "-compression_level",
      "6",
      out,
    ]);
    if (r.status !== 0) throw new Error(`ffmpeg failed: ${r.stderr}`);
    console.log("wrote", out);
    await page.close();
  }
  await browser.close();
} finally {
  server.kill();
}
