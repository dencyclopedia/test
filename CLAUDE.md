# CLAUDE.md

## What this is
A static website that runs open-source text-to-speech models **in the visitor's browser** (WebGPU or WASM). No speech is generated or stored on a server. Revenue later comes from display ads; traffic comes from organic search, earned with tools and our own measured data (no blog).
Name: **OpenTTS**, domain **opentts.app** (decided). In code always use `SITE_NAME` / `DOMAIN` from `src/site.config.ts`, never literals; docs write `{Brand}` / `{Domain}`. We are not affiliated with opentts.ai; never imitate it.

## How to work in a new session
1. Read `STATUS.md`. Do the **first unchecked step** of `docs/BUILD.md` (or what the owner asks).
2. Read the documents that step names before writing code.
3. Check every "Done when" item, then tick the step in `STATUS.md` with a dated note.
4. If a plan document is wrong or outdated, fix the document in the same commit and note it.

## Documents
- `PLAN.md` – architecture, model catalogue, licensing, hosting, testing, risks, open questions
- `SITE-PLAN.md` – the 28 pages, keyword map, research labs, page contents, launch checklist
- `docs/DESIGN.md` – visual system, Voice Field (Three.js), interactions, tool states, page layouts
- `docs/SEO.md` – titles/descriptions, JSON-LD, hreflang, sitemap, budgets, linking, launch + monthly checks
- `docs/ADS.md` – slot zones, AdSlot/house panels, placement rules, switch-on checklist
- `docs/BUILD.md` – ordered build steps and authoritative repository layout
- `docs/spikes/<model>.md` – per-model spike results and decisions

## Rules (always)
- **License:** project is GPL-3.0. Check every dependency's license is GPL-compatible before adding. Every model and voice needs license data in `registry/models.json`; non-commercial weights/voices are never shipped. Excluded: Kitten 1.7B, Phonon 40m, Pocket expresso/ears voice sets, any CC BY-NC.
- **Privacy:** typed text, uploaded files and generated audio never leave the device through our code; the backend stores no text, audio, IP or full user agent. Wording: "never uploaded **by us**". The Playwright privacy test must pass.
- **No cross-origin isolation** (ads need it off); WASM is single-threaded.
- **SEO:** all indexable content in server-rendered HTML; one page per search intent; no new pages without data (`SITE-PLAN.md` §2); no invented FAQs, ratings or numbers. Numbers come from the registry or `data/`.
- **Performance budgets** (`docs/SEO.md` §7) are build-blocking. Three.js loads lazily and never blocks first paint.
- **Ads:** `ADS_ENABLED=false` until the owner decides. Never put ads in or near the tool controls (`docs/ADS.md`).
- **No phases, no time estimates** in plans; one launch.
- Facts not verified are marked [Verify]/[Unverified]; verify before relying on them.

## Commands (once scaffolded)
`pnpm dev` · `pnpm build` · `pnpm test` · `pnpm test:e2e` · `pnpm lint` · `pnpm check`
Playwright: use the pre-installed Chromium; do not run `playwright install`. Pass `--trace off` unless debugging.

## Git
- Work on the branch the session is given; commit there; push with `git push -u origin <branch>`. No pull requests unless asked.
- Do not put AI model names or identifiers in commits, code or docs.
