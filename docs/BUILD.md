# Build plan: step by step

**For:** a Claude Code session (or a person) building the site, with no memory of earlier sessions.
**How to use:** open `STATUS.md`, find the first unchecked step, read that step here, read the documents it names, do it, check every "Done when" item, tick it in `STATUS.md` with a one-line note (date, commit, anything surprising), commit, push. One step (or one sub-step) per session is fine. Never skip a step's checks.
**No phases and no dates.** Steps are ordered by dependency only; the whole site launches once, when step 23 passes (`SITE-PLAN.md` §5).

Documents:
- `PLAN.md`: architecture, models, licenses, hosting, testing, risks.
- `SITE-PLAN.md`: the 28 pages, keyword map, research programme (labs), page contents.
- `docs/DESIGN.md`: visual system, Voice Field, interactions, tool states, page layouts.
- `docs/SEO.md`: titles, structured data, hreflang, budgets, sitemap, linking, launch checklist.
- `docs/ADS.md`: slot zones, AdSlot, house panels, switch-on checklist.
- `CLAUDE.md`: rules for every session.

If a document is wrong or something cannot be done as written (an API changed, a library does not work), do not silently improvise: make the smallest sensible decision, record it in the step's note in `STATUS.md` and update the document in the same commit.

---

## Repository layout (authoritative; replaces `PLAN.md` §5.2)

```
/                         CLAUDE.md, STATUS.md, PLAN.md, SITE-PLAN.md, README.md, LICENSE (GPL-3.0), NOTICE.md
  package.json pnpm-lock.yaml astro.config.mjs tsconfig.json wrangler.jsonc
  .github/workflows/      ci.yml, lighthouse.yml, nightly-engines.yml
registry/                 models.json, schema.json
data/                     lab results (JSON/CSV), committed: speed/, accuracy/, tricky/, voices/, votes/, devices/
public/                   robots.txt, ads.txt (later), favicons, site.webmanifest, fonts/, indexnow key
samples/                  (not committed; generated, uploaded to R2) pre-rendered audio
src/
  site.config.ts          SITE_NAME, DOMAIN, ADS_ENABLED, R2_BASE, API_BASE, LOCALES
  styles/                 tokens.css, global.css
  design/                 motion.ts, voiceColor.ts
  i18n/                   en.json de.json es.json pt.json fr.json, t.ts
  content/                seo.ts (titles etc.), faq.ts, copy for pages
  seo/                    Head.astro, jsonld.ts, hreflang.ts, og template
  layouts/                Base.astro, Page.astro (with rail), Tool.astro
  components/             Astro + React UI kit (Button, Badge, DataTable, charts/, AudioPlayer, Header, Footer, ads/AdSlot …)
  islands/                Tool.tsx, VoicePicker.tsx, Duel.tsx, Galaxy.tsx, RobotBench.tsx, PdfReader.tsx,
                          Pronounce.tsx, Bookshelf.tsx, Timeline.tsx
  visual/                 VoiceField.ts, VoiceFieldIsland.tsx, field2d.ts, poster/
  core/                   adapter.ts, engine-client.ts, store.ts, device.ts, selfcheck.ts, chunker.ts,
                          normalize/, timing.ts, storage.ts, audio/ (player.ts, wav.ts, mp3.ts, analyser.ts)
  engines/                fake/, supertonic/, kokoro/, kitten/, phonon/, piper/, pocket/, espeak/, (sherpa/ shared runtime)
  dev/                    dev-only pages, injected at /_dev/* by astro.config.mjs (Astro skips "_" folders under pages/)
  pages/                  index.astro, [locale]/index.astro, models/[id].astro, voices.astro,
                          [lang]-text-to-speech.astro (or 5 files), arena.astro, licenses.astro,
                          robot-voice-generator.astro, read-pdf-aloud.astro, pronunciation.astro,
                          audiobook-maker.astro, voice-over-generator.astro, methodology.astro,
                          about.astro, privacy.astro, terms.astro, 404.astro, og/[slug].png.ts
worker/                   API Worker: index.ts, routes/vote.ts, run-report.ts, stats.ts, schema.sql
scripts/                  check-registry.ts, fetch-models.ts, render-samples.ts, lab-*.ts, build-data.ts, indexnow.ts
tests/                    unit/, contract/, e2e/, a11y/, seo/, privacy/
docs/                     DESIGN.md SEO.md ADS.md BUILD.md spikes/<model>.md
```

---

## Step 1. Name and domain

**Goal:** the brand exists in one place so nothing else depends on the decision.
- Decided: `SITE_NAME = "OpenTTS"`, `DOMAIN = "opentts.app"`, `SITE_URL = "https://opentts.app"` (`PLAN.md` §12). Before step 22, confirm the domain is registered and the trademark search is done.
- Create `src/site.config.ts` exporting `SITE_NAME`, `DOMAIN`, `SITE_URL`, `ADS_ENABLED = false`, `R2_BASE`, `API_BASE = "/api"`, `LOCALES = ["en","de","es","pt","fr"]`, `REPO_URL`.

**Done when:** no other file in `src/` contains the brand or domain as a literal (a test greps for it once the scaffold exists).

## Step 2. Scaffold and CI

**Goal:** an empty site that builds, tests and deploys to a preview.
- pnpm + Astro (latest stable) with `@astrojs/react`, `@astrojs/sitemap`, Tailwind v4 (Vite plugin), TypeScript strict. `output: "static"`, `trailingSlash: "always"`, `build.format: "directory"`, `site` from config.
- ESLint (typescript-eslint, astro, jsx-a11y), Prettier, Vitest, Playwright (use the pre-installed browser; see `CLAUDE.md`), `@axe-core/playwright`.
- `LICENSE` (GPL-3.0 full text), `NOTICE.md` stub, `README.md` (what it is, how to run).
- `wrangler.jsonc` per `PLAN.md` §5.1 (assets from `./dist`, `html_handling: "auto-trailing-slash"`, `not_found_handling: "404-page"`), with a `main` Worker for `/api/*` (step 11) and `run_worker_first` only for `/api/*` [Verify current wrangler option names].
- `.github/workflows/ci.yml`: install, lint, typecheck (`astro check`), unit tests, build, e2e, a11y.
- Scripts: `dev`, `build`, `preview`, `test`, `test:e2e`, `lint`, `check`.

**Done when:** `pnpm build` produces `dist/index.html`; CI is green on the branch; `pnpm dlx wrangler deploy --dry-run` succeeds.

## Step 3. Design tokens, fonts, themes

Read `docs/DESIGN.md` §3–4.
- `src/styles/tokens.css` exactly as in DESIGN §3.2 (both themes); Tailwind `@theme` mapping to the tokens.
- Self-host Geist, Geist Mono, Instrument Serif (woff2, subset Latin + Latin-Ext; add their OFL license files to `public/fonts/` and `NOTICE.md`). Preload only the two critical files; `font-display: swap`; metric-matched fallback (`size-adjust`) to avoid layout shift.
- Theme: inline script in `<head>` sets `data-theme` before paint (from `localStorage` or `prefers-color-scheme`); toggle component.
- `src/design/motion.ts` (DESIGN §4.1) and `src/design/voiceColor.ts` (§3.3) with unit tests (stable colour per voice id; contrast ≥ 3:1 against `--bg` for dots).

**Done when:** a test page shows both themes with no flash on reload; fonts total ≤ 90 KB; contrast tests pass.

## Step 4. Layouts and component library

Read DESIGN §3.6, §9, ADS §2–4.
- `Base.astro` (head via `seo/Head.astro`, header, footer, ClientRouter), `Page.astro` (12-column grid + 300 px rail at ≥1280 px), `Tool.astro`.
- Components listed in DESIGN §9, including `AdSlot` with house panels (ADS §3–4; `ADS_ENABLED=false` renders house panel only, fixed min-heights per breakpoint).
- Charts: BarChart, DotPlot, Matrix, Sparkline as Astro components rendering SVG at build; optional island for hover/animation.
- `src/dev/index.astro` (served at `/_dev/`; see layout note): noindex gallery of every component in every state and both themes.

**Done when:** `/_dev/` renders all components; axe passes on it; keyboard navigation works for Tabs, Sheet, Popover, Slider, Knob.

## Step 5. Registry and checks

Read `PLAN.md` §4, §5.3, §3.
- `registry/schema.json` (JSON Schema) following PLAN §5.3, plus: per voice `accent`, `genderAsPublished`, `sampleText`, `measured` (filled by labs), per model `upstreamStatus` (maintained/archived), `sizeBytes` per variant, `pageSlug` (`kokoro`, `piper`…).
- `registry/models.json` with entries for the candidate models (data from upstream; mark `status: "hidden"` until each spike passes).
- `scripts/check-registry.ts`: schema validation; every model and voice has license data; no `commercialUse:false` voice in production builds; weights have `sha256` + `bytes`; `revision` is a full commit hash; samples exist (only enforced after step 12). Runs in CI and before build.
- `src/core/registry.ts`: typed accessors and the computed counts used in titles (`n_voices`, `n_languages`, per model, per language).

**Done when:** CI fails on a deliberately broken entry (test included) and passes on the real file.

## Step 6. Core engine layer with a fake engine

Read `PLAN.md` §5.4–5.6.
- `core/adapter.ts` (interface and message types), `engine-client.ts` (one worker per engine, request ids, progress, chunk, done, error, cancel, terminate on switch), `store.ts` (small state store, e.g. a tiny custom store or `zustand`: engine state, audio state, analyser values for visuals), `device.ts` (WebGPU probe, memory, mobile), `selfcheck.ts` (silence/NaN/clipping/noise/length scoring), `chunker.ts`, `normalize/en.ts` (numbers, dates, currency, abbreviations; others later), `storage.ts` (Cache Storage for weights with quota handling and a manager API), `audio/` (streaming player queue on `AudioContext`, `AnalyserNode` export, WAV writer, MP3 via LAME wrapper chosen by bundle size per PLAN §5.6).
- `engines/fake/`: a worker that "downloads" with simulated progress and returns sine-based audio per word, for UI and e2e tests.
- Contract test suite `tests/contract/` that every adapter must pass (PLAN §9.2).

**Done when:** unit tests for chunker, normalizer, self-check (noise, silence, NaN, clipped, truncated, real speech fixture), WAV/MP3 writers pass; the fake engine passes the contract suite.

## Step 7. The tool UI (all states)

Read DESIGN §7 fully and §6.1–6.2.
- `islands/Tool.tsx` + `VoicePicker.tsx` + More panel + downloaded-voices manager + sticky mobile mini-player; every state in DESIGN §7.3, driven by the fake engine; keyboard shortcuts (§6.12).
- Text limit 10,000 chars (config), character counter, paste handling, URL params `?voice=&text=` (text param is never sent anywhere; consider dropping it if privacy review objects).
- Accessible: labelled controls, live region for status, focus management in sheets.

**Done when:** Playwright tests walk through every state using the fake engine (including cancel, error, offline simulation, CPU fallback message); axe passes on each state; the island's JS ≤ 200 KB gz before any engine loads.

## Step 8. Voice Field and fallbacks

Read DESIGN §5.
- `visual/VoiceField.ts` with the ShaderMaterial and presets `hero`, `compact`, `vote`, `galaxy`; `VoiceFieldIsland.tsx` subscribed to the store; loading rules (§5.3); 2D fallback `field2d.ts`; posters generated by a script (headless render, one per theme).
- Performance: DPR cap, fps caps, pause off-screen, reduced load during synthesis.

**Done when:** on the dev page the field reacts to the fake engine's progress and audio; reduced-motion shows the poster; WebGL disabled shows 2D; Lighthouse on `/` unchanged (LCP still the H1/poster); bundle ≤ 160 KB gz lazy.

## Step 9. Word timing and highlight

Read DESIGN §6.1.
- `core/timing.ts` heuristic (syllable-weighted distribution per chunk) with an optional engine-provided timings path; overlay renderer in the tool; click-sentence-to-replay.

**Done when:** unit tests for the heuristic; e2e with the fake engine shows the highlighted word advancing in order and ending at the last word.

## Step 10. Engine spikes and adapters

Read `PLAN.md` §4, §9.1, §5.5. For each engine, first fill `docs/spikes/<model>.md` with the spike checklist (PLAN §9.1), then build the adapter only if the decision is "ship" or "ship experimental". Order (each independent, do one per session):

- **10a Supertonic 3** (ONNX Runtime Web; multilingual; first real engine).
- **10b sherpa-onnx WASM runtime loading**: prove that models can be fetched at runtime instead of packed at build time (PLAN §0). This decides how Piper, Kitten and Pocket are run; if it fails, use ORT Web directly per model.
- **10c Kokoro** (Transformers.js/kokoro-js or ORT; WebGPU fp32 + WASM q8; phonemizer license check).
- **10d KittenTTS 2** (pico/nano/mini; Apache-2.0 only; not the 1.7B).
- **10e Phonon 31m** (Apache-2.0 only; not the 40m variants). Use its word timings for highlight.
- **10f Piper voices** (curated list: only voices whose dataset license allows commercial use; one per language minimum for the 5 language pages + localized pages).
- **10g Pocket TTS** (decision and safeguards in `PLAN.md` §16 item 12: first ask the owner for the full gate text from Hugging Face and record it in the spike file; drop Pocket if it forbids re-hosting or commercial use; only CC0/CC-BY voices; CPU-only: mark "best with a fast CPU" if slow).
- **10h eSpeak NG** (WASM; robot voice tool and labelled fallback).

For each adapter: weights uploaded to R2 via `scripts/fetch-models.ts` (hash, size, registry update); GPU self-check + CPU fallback; contract tests pass; Playwright privacy test (no request carries the text) passes; nightly real-model job added.
**If an engine fails its spike:** set it `hidden` in the registry, remove its model page from the sitemap and nav (the site then has one page fewer; update `SITE-PLAN.md` §2 and `docs/SEO.md` §3), and record why.

**Done when (per engine):** spike file has a decision; adapter passes contract + privacy tests; it works in Chrome (WebGPU), Chrome (WASM forced), Safari and Firefox at least on desktop.

## Step 11. Backend (votes and run reports)

Read `PLAN.md` §5.7.
- `worker/`: routes `POST /api/vote`, `POST /api/run-report`, `GET /api/stats/*`; D1 schema in `schema.sql` (no text, no IP, no full user agent); Turnstile verification on votes; in-memory rate limits; input validation (zod or hand-written); CORS same-origin only.
- `scripts/build-data.ts` snapshots aggregates into `data/votes/` and `data/devices/` at build so pages stay static; thresholds before publishing (PLAN §5.7).
- Tests with Miniflare/`wrangler dev` (unit + e2e).

**Done when:** e2e casts a vote and a report against local D1; stored rows contain only the allowed fields (test asserts columns); invalid input and missing Turnstile are rejected.

## Step 12. Labs (the site's own data)

Read `SITE-PLAN.md` §1 (all) and §4. Each lab is a script that writes versioned files to `data/` with method notes; run with Playwright on real browsers where it measures the browser.
- **12a Samples:** `scripts/render-samples.ts` renders preview samples (3 shared sentences per language per voice) and arena Quick-battle clips (about 30 sentences per language for the best 3 voices per model; `docs/DESIGN.md` §6.4, §6.13), MP3, uploaded to R2, plus peaks JSON for waveforms; registry `sample` fields filled.
- **12b Speed lab:** time to first audio and real-time factor per model × backend × device class; desktop runs automated; phones measured manually with a dedicated `/_dev/bench` page and the results committed.
- **12c Accuracy lab:** ASR round-trip WER per model × category (numbers, dates, names, abbreviations, long sentences). Choose an open ASR (e.g. Whisper large-v3 via a local Python script) and record the choice.
- **12d Tricky text:** fixed inputs × models audio + transcripts + flags.
- **12e Voice measurements:** median pitch and words per minute per voice (for the Galaxy axes and filters).
- **12f License audit:** human-checked table for `/licenses/` from each spike file; links to source license text.
- **12g Seed listening panel:** the arena with an invite token to collect the first votes before launch so the leaderboard is not empty (PLAN §5.7 thresholds apply; below threshold show "not enough data yet").

**Done when:** each `data/` folder has files with a `method.md`, dates and sample sizes; `/_dev/` charts render from them.

## Step 13. Pages

Read `SITE-PLAN.md` §3, DESIGN §6 and §8, SEO §3, §10, §11, ADS §2. Build in this order (shared parts first):
1. Home `/` (tool, hero field, proof strip, voices, tools grid, FAQ).
2. Localized tools `/de/ /es/ /pt/ /fr/` from the same component with `src/i18n/` (drafts; native review in step 20).
3. Model pages (one template, six instances, only engines that passed step 10).
4. `/voices/` with the Galaxy island and full table.
5. Five language pages.
6. `/arena/` (race, duel, tricky grid, device guide, per-language filters).
7. `/licenses/`.
8. Task tools: robot voice (6.6), read PDF aloud (6.7; pdf.js), pronunciation (6.8; IPA from the engine's phonemizer or eSpeak), audiobook maker (6.9; EPUB parsing, queue in IndexedDB), voice-over (6.10).
9. `/methodology/` (methods, downloads, changelog), `/about/`, `/privacy/` (lists every stored field), `/terms/`, `404`.

**Done when (per page):** matches its DESIGN section; all content in server HTML (test with JS disabled); AdSlot zones present per ADS §2; e2e smoke test; axe passes.

## Step 14. SEO implementation

Read `docs/SEO.md` fully.
- `seo/Head.astro` (title, description, canonical, hreflang, OG, Twitter, theme-color), `content/seo.ts` with every route from SEO §3, `jsonld.ts` (§4), FAQ (§5), sitemap with hreflang and real `lastmod`, robots.txt, OG image generation (§9), favicons and manifest.
- Tests in `tests/seo/`: unique titles/descriptions, length limits, one H1, canonical present and absolute, hreflang reciprocal, JSON-LD parses and has required fields, sitemap has exactly the indexable pages, no internal broken links, every page ≤ 2 clicks from `/`, minimum unique text.

**Done when:** all SEO tests pass; Rich Results Test (manual, one per page type) shows no errors.

## Step 15. Ads readiness

Read `docs/ADS.md`.
- Confirm every page has its zones and house panels; anchor zone wiring exists (hidden while the mini-player shows) but renders nothing while `ADS_ENABLED=false`.
- A test toggles `ADS_ENABLED=true` with a fake ad script that fills slots with same-size boxes after a delay: CLS stays ≤ 0.05 and no slot appears within 160 px of the tool controls.

**Done when:** that test passes; no ad network code is in the production bundle.

## Step 16. Analytics and search tools

Read SEO §12. Cloudflare Web Analytics snippet (production only); product events without text; privacy test covers them. Prepare (not yet submit) Search Console DNS verification and Bing; IndexNow key file and `scripts/indexnow.ts`.

**Done when:** events visible in a preview; privacy test passes with analytics on.

## Step 17. Performance hardening

Lighthouse CI (`.github/workflows/lighthouse.yml`) with SEO §7 budgets on one URL per page type; bundle-size check; image audit; fix until green.

**Done when:** CI budgets pass on all page types, mobile profile.

## Step 18. Accessibility hardening

DESIGN §10: keyboard pass of every page and tool, screen reader check (VoiceOver + NVDA if available, or at least the accessibility tree), reduced motion, 200% zoom, contrast in both themes.

**Done when:** axe clean on every page and tool state; manual checklist in `STATUS.md` ticked.

## Step 19. Privacy and security

PLAN §9.4 and §10: Playwright privacy test on every engine and tool (no request contains typed text or PDF/EPUB content); CSP and security headers from the Worker (`default-src 'self'`; allow R2 domain, Turnstile, analytics; `wasm-unsafe-eval` for WASM; no `unsafe-inline` scripts except the theme script by hash); `Permissions-Policy`; dependency license audit (`license-checker` or similar) against GPL-3.0 compatibility; `NOTICE.md` generated.

**Done when:** privacy and header tests pass; license audit has no incompatible package.

## Step 20. Content and translation review

All page copy final (no lorem, no placeholder numbers), localized pages reviewed by native speakers (`SITE-PLAN.md` §8 item 5); localized titles/descriptions approved; example texts natural for each locale.

**Done when:** reviewer names/dates recorded in `STATUS.md`; no `TODO` strings in `dist/` (test).

## Step 21. Deploy infrastructure

Requires step 1 closed. Cloudflare account: R2 bucket for weights and samples (public via custom domain, e.g. `models.{Domain}`, with CORS for the site origin and long cache headers), D1 database, Worker + static assets on `{Domain}`, redirects (`www`, `http`), preview environment with `noindex`. Upload weights and samples; verify hashes from the site.

**Done when:** production URL serves the site; a model downloads from R2 and speaks; `/api/` works; preview hosts send `X-Robots-Tag: noindex`.

## Step 22. Launch

Run `SITE-PLAN.md` §5 and `docs/SEO.md` §14 checklists in full, plus the real-device matrix (PLAN §9.3). Then: submit sitemap to Search Console and Bing, ping IndexNow, publish launch posts (SEO §13).

**Done when:** every checklist item is ticked in `STATUS.md`.

## Step 23. After launch (recurring) and switching ads on

- Weekly for the first month, then monthly: SEO §15 (indexing, queries per page, CTR, Core Web Vitals), lab refresh rules (`SITE-PLAN.md` §1.8), vote/report thresholds reached → publish results.
- When the owner decides: `docs/ADS.md` §8 switch-on checklist.
