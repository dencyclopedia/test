# SEO specification

**Read with:** `SITE-PLAN.md` (pages, keyword data, research programme), `docs/DESIGN.md` (layout), `docs/ADS.md` (ad slots), `docs/BUILD.md` (where each item is built).
**Main goal of the site:** as much organic search traffic as possible, earned with useful tools and our own measured data, not with blog posts.
**Brand:** written as `{Brand}` / `{Domain}` below. In code these come from `src/site.config.ts` (`SITE_NAME`, `DOMAIN`). Decided values: `{Brand}` = OpenTTS, `{Domain}` = opentts.app (`PLAN.md` §12). Never target the brand searches of opentts.ai.

Facts about search engines that may have changed are marked [Verify]; check them against Google Search Central / Bing Webmaster docs when implementing.

---

## 1. Principles

1. **One search intent, one page** (`SITE-PLAN.md` §2.2). Never create two pages that compete for the same query; add a section or anchor instead.
2. **The answer is above the fold.** On tool pages the working tool is the first thing; on data pages the key number or table is the first thing. Explanations come below.
3. **Every claim has a number, every number has a method.** Data comes from our labs (`SITE-PLAN.md` §1) with a link to `/methodology/`. This is what makes the pages linkable and distinct from competitors.
4. **All indexable content is in the server-rendered HTML.** React islands enhance; they never hold the only copy of text, tables, voice names or links. Tabs keep their content in the DOM.
5. **Fast and stable:** Core Web Vitals budgets (§7) are build-blocking.
6. **No filler, no invented FAQs, no AI-padding.** Short pages with real data beat long generic pages.

---

## 2. URLs

- Lowercase, hyphenated, **trailing slash** on every page (`/models/kokoro/`). Requests without the slash redirect (301) to the slash version (Cloudflare `html_handling: auto-trailing-slash`, `PLAN.md` §5.1) [Verify the redirect is 301/307 and add a Worker rule for 301 if needed].
- English at the root; localized tool pages under `/de/ /es/ /pt/ /fr/`.
- Voice anchors use the voice's registry id: `/models/kokoro/#af_heart`. The id is also the element `id`.
- Filters on `/voices/` and `/arena/` use query parameters (`?lang=es&model=kokoro`). Filtered URLs carry `<link rel="canonical">` to the unfiltered page and are not in the sitemap.
- Never change a URL after launch. If unavoidable: 301 redirect in `public/_redirects` or the Worker, and update internal links.
- Only `https://{Domain}/` (no `www`). Redirect `www` and `http` to it (Cloudflare rules).

---

## 3. Page metadata (titles, descriptions, H1)

Rules:
- Title ≤ 60 characters where possible (Google truncates by pixel width, about 580 px [Verify]); primary keyword first; brand last after ` · `.
- Description 140–160 characters, a concrete promise with a number, no keyword lists.
- One H1 per page; it can differ from the title (more natural).
- Numbers (voice counts, languages) are **computed from the registry at build time**, never hard-coded. Placeholders: `{n_voices}`, `{n_languages}`, `{n_models}`, `{model.n_voices}`, `{lang.n_voices}`.
- Store all of this in `src/content/seo.ts` (one object per route; localized strings in `src/i18n/<lang>.json`), so a test can check length and uniqueness.

| Route | Title | Meta description | H1 |
|---|---|---|---|
| `/` | Free Text to Speech Online – {n_voices} Voices, MP3 · {Brand} | Free text to speech that runs in your browser: {n_voices} natural voices in {n_languages} languages, MP3/WAV download, no sign-up and no limit. Your text is never uploaded by us. | Free text to speech, right in your browser |
| `/de/` | Text vorlesen lassen – kostenlos, ohne Anmeldung · {Brand} | Text vorlesen lassen mit KI-Stimmen direkt im Browser: kostenlos, ohne Anmeldung, ohne Limit, als MP3 speichern. Ihr Text wird von uns nicht hochgeladen. | Text vorlesen lassen – kostenlos im Browser |
| `/es/` | Texto a voz gratis online – voces IA en MP3 · {Brand} | Convierte texto a voz gratis en tu navegador: voces de IA naturales en español y más idiomas, descarga MP3, sin registro y sin límite. | Texto a voz gratis, en tu navegador |
| `/pt/` | Texto para voz grátis – gerador de voz IA · {Brand} | Converta texto em voz grátis no navegador: vozes de IA naturais em português e outros idiomas, baixe em MP3, sem cadastro e sem limite. | Texto para voz grátis, no seu navegador |
| `/fr/` | Synthèse vocale gratuite en ligne – voix IA · {Brand} | Synthèse vocale gratuite dans votre navigateur : voix IA naturelles en français et d'autres langues, téléchargement MP3, sans inscription ni limite. | Synthèse vocale gratuite, dans votre navigateur |
| `/models/kokoro/` | Kokoro TTS Online – All {model.n_voices} Voices, Tested · {Brand} | Try Kokoro TTS (82M) in your browser. Hear all {model.n_voices} voices, compare speed on real devices, accuracy scores and the license for commercial use. | Kokoro TTS: every voice, measured |
| `/models/piper/` | Piper TTS Online – {model.n_voices} Voices, {model.n_languages} Languages · {Brand} | Run Piper TTS voices in your browser. Listen to {model.n_voices} voices in {model.n_languages} languages, see speed and accuracy data and each voice's license. | Piper TTS: voices, speed and licenses |
| `/models/pocket-tts/` | Pocket TTS Online – Kyutai Voices in Your Browser · {Brand} | Try Kyutai's Pocket TTS without installing anything. Listen to every voice, see measured speed on CPUs and phones, and check the license. | Pocket TTS, in your browser |
| `/models/kittentts/` | KittenTTS Online – Tiny TTS Model, {model.n_voices} Voices · {Brand} | Try KittenTTS in your browser: a tiny model with {model.n_voices} voices. Measured speed on real devices, accuracy, languages and license. | KittenTTS: tiny model, measured |
| `/models/supertonic/` | Supertonic TTS Online – {model.n_languages} Languages · {Brand} | Try Supertonic 3 text to speech in your browser: {model.n_languages} languages, measured speed and accuracy, voices and license details. | Supertonic TTS, tested |
| `/models/phonon/` | Phonon TTS Online – {model.n_voices} English Voices · {Brand} | Try the Phonon 31M text-to-speech model in your browser. {model.n_voices} English voices with speed, accuracy and license data. | Phonon TTS: voices and measurements |
| `/voices/` | TTS Voices – Hear All {n_voices} Free AI Voices · {Brand} | Listen to {n_voices} free text-to-speech voices from {n_models} open models. Filter by language, gender, accent, speed and commercial license. | Every voice, one place |
| `/spanish-text-to-speech/` | Spanish Text to Speech – Free, Natural Voices · {Brand} | Free Spanish text to speech in your browser. The {lang.n_voices} best Spanish voices, ranked by our listening tests, with MP3 download. | Spanish text to speech |
| `/japanese-text-to-speech/` | Japanese Text to Speech – Free Japanese TTS · {Brand} | Free Japanese TTS in your browser: compare {lang.n_voices} Japanese voices, see how each handles kanji and numbers, and download MP3. | Japanese text to speech |
| `/chinese-text-to-speech/` | Chinese Text to Speech – Free Mandarin TTS · {Brand} | Free Chinese (Mandarin) text to speech in your browser. {lang.n_voices} voices compared on accuracy and speed, with MP3 download. | Chinese text to speech |
| `/french-text-to-speech/` | French Text to Speech – Free Natural Voices · {Brand} | Free French text to speech in your browser: {lang.n_voices} French voices ranked by listeners, with MP3 download and no sign-up. | French text to speech |
| `/hindi-text-to-speech/` | Text to Speech Hindi – Free Hindi Voice Generator · {Brand} | Free Hindi text to speech in your browser: natural Hindi voices, Devanagari and Hinglish input, MP3 download, no sign-up. | Hindi text to speech |
| `/arena/` | TTS Arena & Leaderboard – Blind Voice Battles · {Brand} | Vote in blind battles between open-source TTS voices, then see the leaderboard: listener ratings, accuracy and real-device speed for {n_models} models. | TTS Arena: which voice really sounds best? |
| `/licenses/` | Text to Speech Commercial Use – License Checker · {Brand} | Can you use these AI voices commercially, on YouTube or in a game? Every model and voice's license, checked from the source. | Can I use it commercially? |
| `/robot-voice-generator/` | Robot Voice Generator – Free Text to Robot Speech · {Brand} | Make a robot voice from text, free and online. Tune pitch, speed and effects, hear it live and download MP3. No sign-up. | Robot voice generator |
| `/read-pdf-aloud/` | Read PDF Aloud – Free PDF to Audio, Private · {Brand} | Open a PDF and have it read aloud with natural voices. Follow the highlighted text, skip around, export to MP3. The file stays on your device. | Read a PDF aloud |
| `/pronunciation/` | Pronunciation Generator – Hear Any Word Spoken · {Brand} | Hear how to pronounce any word in {n_pron_languages} languages, slowed down, with IPA and several voices to compare. Free, no sign-up. | Pronunciation generator |
| `/audiobook-maker/` | Free Audiobook Maker – EPUB & Text to MP3 · {Brand} | Turn an EPUB or long text into an audiobook in your browser: chapters, natural voices, MP3 per chapter. Nothing is uploaded by us. | Audiobook maker |
| `/voice-over-generator/` | Free Voice Over Generator – AI Narrator · {Brand} | Free AI voice-over for videos: write lines, pick voices, set pauses on a timeline and export MP3 or WAV. Commercial-use voices marked. | Voice-over generator |
| `/methodology/` | How We Test TTS Models – Methods & Data · {Brand} | How {Brand} measures speed, accuracy and listener preference for open TTS models. Methods, raw data downloads (CC BY 4.0) and changelog. | How we test |
| `/about/` | About {Brand} | {Brand} is an open-source (GPL-3.0) site that runs text-to-speech models on your own device. Who builds it and why. | About {Brand} |
| `/privacy/` | Privacy · {Brand} | What {Brand} stores (very little), what it never stores (your text and audio), and how ads and consent work. | Privacy |
| `/terms/` | Terms of Use · {Brand} | Terms for using {Brand} and the voices it offers, including model licenses and responsible use. | Terms of use |

The localized titles and descriptions are drafts; a native reviewer must approve them (`docs/BUILD.md`, content step). Do not machine-translate the final versions without review.

---

## 4. Structured data (JSON-LD)

Generated by `src/seo/jsonld.ts`; one `<script type="application/ld+json">` per page holding an `@graph`. Validate every page in CI with a schema.org validator (e.g. `schema-dts` types at compile time plus a test that parses each page's JSON-LD) and spot-check with Google's Rich Results Test before launch.

| Page type | Types |
|---|---|
| All pages | `WebSite` (with `name`, `url`; only on `/`), `Organization` (name, logo, `sameAs` → GitHub repo), `BreadcrumbList` (all except home) |
| Tool pages (home, localized, 5 task tools, language pages) | `WebApplication`: `name`, `applicationCategory: "MultimediaApplication"`, `operatingSystem: "Any (web browser)"`, `offers: {price: 0, priceCurrency: "USD"}`, `browserRequirements`, `inLanguage`. **No `aggregateRating`** (we have no reviews; invented ratings violate guidelines) |
| Model pages | `SoftwareApplication` for the model (name, `softwareVersion`, `license` URL, `author` = upstream org, `url` = upstream repo) + `ItemList` of voices, each `AudioObject` (`name`, `contentUrl` = sample, `encodingFormat: "audio/mpeg"`, `duration`, `inLanguage`, `transcript` = the sample sentence) |
| `/voices/` | `ItemList` of `AudioObject` (first 100 only, to keep the HTML light) |
| `/arena/`, `/methodology/` | `Dataset`: `name`, `description`, `license: "https://creativecommons.org/licenses/by/4.0/"`, `creator`, `dateModified`, `variableMeasured`, `distribution` (`DataDownload` with `contentUrl` to CSV/JSON, `encodingFormat`), `measurementTechnique` |
| `/licenses/` | `Dataset` (the license table) |

Rules: values come from the registry and lab data, never hand-typed; `dateModified` is the real data date.

---

## 5. FAQ blocks

- A page may have a short FAQ (3–6 questions) **only** with questions people really ask: from Search Console queries after launch, from "People also ask" boxes seen in research, or from support messages. At launch, use only these seed questions (taken from the keyword data in `SITE-PLAN.md` Appendix A):
  - Home: "Is it really free and unlimited?", "Is my text uploaded?", "Can I download MP3?", "Does it work offline?"
  - `/licenses/`: "Can I use these voices on YouTube?", "Can I use them commercially?", "Do I need to credit the model?"
  - Model pages: "Is {model} free for commercial use?", "How do I run {model} locally?", "Which {model} voice is best?" (answered with our ranking)
  - `/read-pdf-aloud/`: "Is my PDF uploaded?", "Can it read scanned PDFs?" (honest answer: not at launch, unless OCR is added)
- Answers are 1–3 sentences, with numbers where possible, and visible on the page (`<details>` elements).
- `FAQPage` JSON-LD: add it (Google shows FAQ rich results only for some authoritative sites [Verify current eligibility], but the markup is harmless and helps other engines and AI answers). It must match the visible text exactly.

---

## 6. International SEO

- Pages with translations: `/` (en), `/de/`, `/es/`, `/pt/`, `/fr/`. All five are tool pages with the same function.
- Each of the five has `<link rel="alternate" hreflang="…">` to all five plus `hreflang="x-default"` → `/`. Codes: `en`, `de`, `es`, `pt`, `fr` (language only; `pt` targets Brazil in content and examples, which is where demand is). Self-reference included. Also add the same in the sitemap (`xhtml:link`) [Either one is enough; doing both is fine if consistent].
- `<html lang>` matches each page. All English pages: `lang="en"`.
- English language pages (`/spanish-text-to-speech/` etc.) are **not** translations of `/es/`; they target English searchers and have no hreflang. They link to the matching localized tool ("Prefer Spanish? → /es/") where one exists.
- No automatic redirects by browser language or IP (bad for crawlers and users). A dismissible banner may suggest the localized page.
- Localized pages need localized: UI, title/description, H1, example text, default voice in that language, alt texts, FAQ, OG image text, and internal link anchor text.

---

## 7. Performance budgets and Core Web Vitals

Budgets (mobile, mid-range device, 4G profile), enforced by Lighthouse CI (`@lhci/cli`) on every pull request against a preview build, for one URL of each page type:

| Metric | Budget (fails CI) | Notes |
|---|---|---|
| LCP | ≤ 2.0 s (lab) | LCP element is the H1 or a static poster image, never the WebGL canvas |
| CLS | ≤ 0.05 | Ad slots, images, fonts all reserve space (`docs/ADS.md` §4) |
| TBT (lab proxy for INP) | ≤ 200 ms | Field INP target ≤ 200 ms |
| Lighthouse Performance | ≥ 90 | SEO ≥ 100, Accessibility ≥ 95, Best Practices ≥ 95 |
| JS before interaction | ≤ 120 KB gz content pages, ≤ 200 KB tool pages | `size-limit` or a custom check on `dist/` |
| Fonts | ≤ 90 KB, `font-display: swap`, subsetted, preloaded only the 2 critical files | |
| Images | AVIF/WebP via Astro `<Image>`, explicit width/height, lazy below the fold | |

Field data: Cloudflare Web Analytics shows Core Web Vitals; Search Console's Core Web Vitals report after traffic arrives. Re-check with ads on (`docs/ADS.md` §6).

---

## 8. Crawling and indexing

- **Sitemap:** `@astrojs/sitemap` generating `/sitemap-index.xml` + `/sitemap-0.xml`, containing exactly the 28 indexable pages (+ hreflang links). `lastmod` from the content/data date, not the build date (fake freshness is ignored or penalised).
- **robots.txt** (in `public/`):
  ```
  User-agent: *
  Allow: /
  Disallow: /api/
  Disallow: /_dev/
  Sitemap: https://{Domain}/sitemap-index.xml
  ```
  Do not block model weights or audio samples from crawlers by robots (samples are useful in search); weights are on the R2 domain and not linked as pages.
- **AI crawlers:** allow (GPTBot, ClaudeBot, PerplexityBot, Google-Extended) by default: being cited in AI answers brings visitors. Revisit if bandwidth on samples becomes a cost.
- **Canonical:** every page has a self-referencing absolute canonical with trailing slash. Filtered and parameter URLs canonicalise to the base page.
- **noindex:** `/_dev/` (component gallery), the 404 page, any preview deployments (preview hostnames send `X-Robots-Tag: noindex` from the Worker).
- **404 page:** real 404 status (Cloudflare `not_found_handling: 404-page`), with search-like links to the main pages.
- **Duplicate content checks:** a CI test fails if two pages share a title or description, or if any page has fewer than about 150 words of visible unique text (tool pages count the tool's labels and the content below).
- **IndexNow:** on each production deploy, POST the changed URLs to IndexNow (Bing, Yandex and others) with the key file in `public/`. Google does not use IndexNow; it uses the sitemap.

---

## 9. Social and share images

- Each page has a generated Open Graph image (1200×630) built at build time from a template: page title, a key number ("54 voices", "WER 2.1%"), the voice-colour gradient and brand. Tool: `satori` + `@resvg/resvg-js` in an Astro endpoint `src/pages/og/[slug].png.ts` [Verify both work in the Astro build on Node; otherwise use Playwright screenshots of an HTML template].
- Tags: `og:title`, `og:description`, `og:image` (+ width/height/alt), `og:url`, `og:type` (`website`), `og:locale` (+ `og:locale:alternate` on localized pages), `twitter:card=summary_large_image`.
- Favicon set: SVG favicon, 32 px PNG, 180 px Apple touch icon, `site.webmanifest`.

---

## 10. Internal linking (build into templates, not by hand)

| From | Links to |
|---|---|
| Header (all pages) | Voices, Models (6), Leaderboard, Tools (5), Languages (5 + localized) |
| Footer (all pages) | Every page except privacy/terms duplicates; GitHub repo |
| Home / localized tool | Top voices (anchors on model pages), `/arena/`, each task tool, each language page, `/licenses/` |
| Model page | Its voices' anchors, `/voices/?model=x`, its leaderboard row (`/arena/#model-x`), language pages it speaks, `/licenses/#model-x`, 2 related models ("Compared with…"), tools it suits best |
| Voice row (anywhere) | Its model page anchor; "Use this voice" → home with `?voice=` (not indexed) |
| Language page | Models that speak it, the best voices (anchors), the localized tool if any, `/pronunciation/?lang=` |
| Leaderboard | Every model page, `/methodology/#speed` etc. for each metric, `/licenses/` |
| Task tools | Best voices for the job (from data), the language pages, `/licenses/` (voice-over especially) |
| Methodology | Leaderboard sections, data downloads, GitHub |

Anchor text describes the target ("Kokoro TTS voices", not "click here"). Every indexable page must be reachable within 2 clicks of `/`; a build test crawls `dist/` and checks this and that there are no broken internal links (also no links to `/api/` in content).

---

## 11. Content rules per page type

- **Tool pages:** tool first. Below: "How it works" (3 steps, with the privacy promise), best voices for this page's language/task (data), a short table of models used, FAQ (§5). 300–700 words total visible text is enough.
- **Model pages:** spec sheet (size, languages, voices, license, speed on 3 device classes, WER), all voices playable, accuracy by category, "Run it yourself" (code for running locally, links upstream), changelog of the model in our registry.
- **Language pages:** the best voices for that language ranked by listener votes/accuracy, the tool preset to that language, script/number handling notes measured by the tricky-text test, link to the localized tool.
- **Data pages:** every chart has a caption with sample size, date and method link; every table has a CSV download.
- Text is written by a person or carefully edited; facts from the registry and data files only. Dates shown as "Updated {date}" from data.
- Images and audio: descriptive `alt`; samples have a visible transcript.

---

## 12. Analytics and search tools

- **Cloudflare Web Analytics** (cookieless, no consent banner needed for it [Verify for EU]): page views, referrers, Core Web Vitals.
- **Product events** (own, via the backend or Web Analytics custom events if available [Verify]): `model_loaded`, `audio_generated` (with model, voice, char-count bucket), `download`, `vote`, `match_completed`, `match_voice_adopted` (whether the visitor switched to their match: the measure of whether Voice Match is useful). **Never** text, never audio. `audio_generated` counts per voice also feed the "Most used" popularity column (`SITE-PLAN.md` §1.4).
- **Google Search Console:** Domain property (DNS TXT verification), plus URL-prefix properties for `/de/ /es/ /pt/ /fr/` for per-country reporting. Submit the sitemap.
- **Bing Webmaster Tools:** import from Search Console; submit sitemap; IndexNow key.
- The owner also has a Search Data tool (Search Console, GA4 and Bing reports via MCP) available to Claude sessions: use it after launch for audits, indexing checks and monthly reviews.

---

## 13. Off-page: earning links and mentions (organic traffic depends on it)

No paid links, no link schemes. Earn them with the data:
1. **Launch posts** where the audience is: Show HN (Hacker News), r/LocalLLaMA, r/TextToSpeech, r/opensource, Product Hunt, relevant Discord servers. Lead with a finding ("We measured 7 open TTS models on 12 devices: here is what runs on a phone").
2. **Upstream projects:** offer each model's maintainers a link to their model page ("Try in browser") via an issue or PR to their README where appropriate; they often accept browser demos.
3. **Data citations:** the CC-BY data (`/methodology/`) asks for attribution with a link; post the dataset on Hugging Face Datasets and Kaggle with a link back.
4. **Hugging Face Space** pointing to the site for each supported model (if allowed by the model's terms).
5. **Comparison updates:** when a new model is added, publish the measurements and announce them (the changelog). This is a "news" hook without blog posts.
6. **GitHub repo** README with live links to the site; awesome-lists for TTS and WebGPU.

---

## 14. SEO launch checklist

- [ ] All 28 pages render with unique title, description, H1, canonical; test passes.
- [ ] hreflang set on the 5 tool pages, validated (e.g. with Search Data `multilingual_check` after launch, or a crawler before).
- [ ] JSON-LD valid on every page type; Rich Results Test on one of each.
- [ ] Sitemap has exactly 28 URLs; robots.txt correct; `/api/` and `/_dev/` blocked/noindexed.
- [ ] Lighthouse CI passes budgets (§7) on all page types.
- [ ] No broken internal links; every page within 2 clicks.
- [ ] OG images exist for all pages; share preview checked.
- [ ] 404 returns status 404; `www`/`http`/no-slash redirect once, with 301.
- [ ] Search Console + Bing verified; sitemap submitted; IndexNow key live.
- [ ] Cloudflare Web Analytics live; privacy test passes.
- [ ] Launch posts (§13) drafted, each with a real finding.

## 15. After launch (repeat monthly)

- Week 1–4: check indexing of all 28 URLs (Search Console URL inspection or Search Data `indexing_watchlist`); fix any "Discovered – not indexed" by improving content and internal links.
- Monthly: queries per page (are pages ranking for their mapped keywords from `SITE-PLAN.md` §2.2?); new queries with impressions but no page (candidates for a new section or, if large and distinct, a new page); CTR below expectation → rewrite title/description; Core Web Vitals field data.
- Data freshness: re-run the labs when a model or browser updates (`SITE-PLAN.md` §1.8); update `dateModified`.
- Add a page only when Search Console shows a distinct intent with real demand (e.g. a single voice with hundreds of impressions).
