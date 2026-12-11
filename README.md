# OpenTTS

A static website that runs open-source text-to-speech models in the visitor's browser (WebGPU or WASM). Typed text and generated audio are never uploaded by us. Licensed GPL-3.0.

Read `CLAUDE.md` for the rules, `STATUS.md` for progress and `docs/BUILD.md` for the build steps.

## Run it

Requires Node 22+ and pnpm 10.

```bash
pnpm install
pnpm dev        # local dev server
pnpm build      # static site into dist/
pnpm test       # unit tests
pnpm test:e2e   # Playwright (builds and previews the site)
pnpm lint
pnpm check      # astro check + tsc
```

Playwright uses the pre-installed Chromium at `/opt/pw-browsers/chromium` (override with `PW_CHROMIUM_PATH`); do not run `playwright install` locally.
