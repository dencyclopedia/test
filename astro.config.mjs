import { defineConfig } from "astro/config";
import react from "@astrojs/react";
import sitemap from "@astrojs/sitemap";
import tailwindcss from "@tailwindcss/vite";
import { readdir, rm } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { SITE_URL } from "./src/site.config.ts";

// Astro does not route folders that start with "_", so the dev pages live in
// src/dev/ and are injected at /_dev/<name>/ (noindex, excluded from the sitemap).
function devRoutes() {
  return {
    name: "dev-routes",
    hooks: {
      "astro:config:setup": ({ injectRoute }) => {
        injectRoute({
          pattern: "/_dev",
          entrypoint: "./src/dev/index.astro",
        });
        injectRoute({
          pattern: "/_dev/engine",
          entrypoint: "./src/dev/engine.astro",
        });
        injectRoute({
          pattern: "/_dev/field",
          entrypoint: "./src/dev/field.astro",
        });
        injectRoute({
          pattern: "/_dev/tool",
          entrypoint: "./src/dev/tool.astro",
        });
        injectRoute({
          pattern: "/_dev/tokens",
          entrypoint: "./src/dev/tokens.astro",
        });
      },
    },
  };
}

// ONNX Runtime's .wasm files (15 and 29 MB) are served from the models bucket, not from the
// site: Cloudflare Workers assets are limited to 25 MiB, and the files are only needed when a
// visitor loads a model. Bundling emits them anyway, so drop them after the build.
function dropOrtWasm() {
  return {
    name: "drop-ort-wasm",
    hooks: {
      "astro:build:done": async ({ dir }) => {
        const assets = fileURLToPath(new URL("_astro/", dir));
        for (const f of await readdir(assets))
          if (/^ort-wasm.*\.wasm$/.test(f)) await rm(assets + f);
      },
    },
  };
}

export default defineConfig({
  site: SITE_URL,
  output: "static",
  trailingSlash: "always",
  build: { format: "directory" },
  integrations: [
    react(),
    sitemap({ filter: (page) => !page.includes("/_dev/") }),
    devRoutes(),
    dropOrtWasm(),
  ],
  vite: { plugins: [tailwindcss()] },
});
