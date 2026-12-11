# Site plan: pages, data and search strategy

**Companion to `PLAN.md`** (which covers engines, architecture and licensing). This file covers what pages the site has, what each page contains, where its data comes from, and which searches it targets.
**Written:** 2026-12-10. **Name:** OpenTTS at `opentts.app` (decided 2026-12-10, `PLAN.md` §12).
**Implementation specs:** `docs/SEO.md` (titles, structured data, hreflang, budgets), `docs/DESIGN.md` (page layouts and interactions), `docs/ADS.md` (ad slots), `docs/BUILD.md` (build steps).

---

## 0. The idea in one paragraph

The site is **a tool first and a measurement lab second**. There is no blog. Every page is either something you *use* (the speech tool, set up for one job or one language) or something we *measured* (speed, accuracy, size, license, device support, listener preference), presented as tables, audio and short verdicts. Every number on the site comes from our own repeatable test harness, carries a "measured on" date and a method version, and can be downloaded as open data. A page that has nothing measured or built on it does not get published.

### Why this shape (evidence, not taste)

- **Tools win, articles don't.** ttsmaker.com earns about 9,800 of its roughly 9,950 estimated monthly US visits on its homepage tool; each of its blog posts earns under 5 (DataForSEO Labs, US). The competitor that matches our concept, offlinetts.com, ranks with **per-voice pages, per-language tool pages and per-engine app pages**, not its blog.
- **The head terms are out of reach at launch.** "text to speech" (301,000/month US, difficulty 79) and "text to speech free" (40,500, difficulty 54–64) are held by large brands. Our growth has to come from many mid-size, low-difficulty searches (below).
- **Non-English searches are easy and underserved.** Native-language searches have real volume and very low difficulty (2–8): "texto para voz" (Brazil, 5,400/month, difficulty 2), "text vorlesen lassen" (Germany, 6,600), "texto a voz" (Spain, 5,400), "text to speech hindi" (India, 9,900). In India and Brazil, small free tools (voicemaker.in, crikk.com, ttsmaker) rank in the top 3.
- **Our audience's own searches are growing fast.** "kokoro voices" +805% year on year, "local tts" +191%, "best open source tts" +180%, "kokoro tts" +89–190%, "text to speech no sign up" +143%.

All figures: DataForSEO, Google Ads and Labs data pulled 2026-12-10, US unless a country is named. Volumes are monthly averages over 12 months and are estimates. "Difficulty" is the DataForSEO Labs keyword difficulty (0–100). The full keyword table is in Appendix A.

---

## 1. The research programme (where all content comes from)

This is the core of the content strategy. Each programme produces a dataset; pages are generated from the datasets. We run them ourselves, publish the method, and publish the raw data under CC-BY-4.0 (a reason for others to cite and link to us).

### 1.1 Speed lab

- **What:** time to first audio, real-time factor (seconds of compute per second of audio), download size, peak memory, load time from cache.
- **How:** a fixed Playwright harness runs every model and every backend (WebGPU, WASM single-threaded) on a fixed passage set, on a fixed device panel. Panel (minimum): low-end Windows laptop (integrated GPU), mid-range Windows laptop with discrete GPU, Apple-silicon MacBook, mid-range Android phone, recent iPhone. Real devices, not emulators; report median of 5 runs.
- **Output:** `data/speed/<model>/<device>.json` → speed tables on model pages, the leaderboard, and "will this run on my device?" hints in the tool.
- **Unique because:** model cards quote speeds on server GPUs; nobody publishes the same browser models measured side by side on the same consumer devices.

### 1.2 Accuracy lab (does it say what you typed?)

- **What:** word error rate (WER) after transcribing our own output with an open speech-recognition model, per model and per language.
- **How:** a public test set per language of about 100 sentences, written by us, grouped by difficulty: plain sentences, numbers and currency (`$1,250.50`), dates (`03/04/2025`), abbreviations (`Dr.`, `St.`, `e.g.`), acronyms (`NASA`, `COVID-19`), names and places, URLs and email addresses, long sentences (60+ words), questions and exclamations.
- **Output:** WER per category per model. "Kokoro reads dates wrong 30% of the time" is a fact users care about; an average hides it.
- **Caveat to print on every table:** ASR round-trip measures intelligibility, not naturalness. It is a regression signal, not a quality verdict (the same caveat as `PLAN.md` §9.2).

### 1.3 Text-handling stress test (side-by-side audio)

- **What:** the same tricky inputs read by every model, as audio players in a grid: numbers, money, dates, times, units (`5 km`, `72°F`), abbreviations, heteronyms ("I *read* it yesterday" vs "I will *read*"), emoji, URLs, names from many cultures, all-caps, code-like text.
- **Output:** a "How each model reads tricky text" page plus a short section on each model page. Users hear the failure instead of reading about it.
- **Also used for:** our own normalization layer. Each failure we fix becomes a before/after example.

### 1.4 Listener preference (our own blind tests)

- **Seed panel (before launch):** the owner plus recruited native speakers run blind A/B tests per language with a fixed protocol: 20 sentence pairs, randomized order, loudness-matched audio, so the leaderboard is not empty on day one. Labelled with its panel size.
- **Public voting (from launch; backend decided 2026-12-10, `PLAN.md` §5.7):** an on-site "Which sounds better?" vote, the TTS-Arena approach but limited to browser-runnable models and broken down **per language**. Votes go to a Cloudflare Worker + D1 database; one vote per session; no text, no IP storage. TTS Arena (Hugging Face) is mainly English and includes cloud models, so a per-language, browser-only ranking does not exist yet.
- **Where votes are collected (decided 2026-12-10):** most votes come from **Voice Match** (`docs/DESIGN.md` §6.13), a short blind test that finds the visitor's best voice; every round is a blind vote. It is offered after the first generation on every tool page (in the space below the tool), from the voice picker, and as a section on `/arena/`, model pages (this model vs rivals), language pages and localized homepages (voices in that language). The plain duel on `/arena/` stays for people who just want to vote.
- **Device reports:** one opt-in question per visitor, remembered site-wide, asked after their first successful generation on any tool page; never per page.
- **Popularity (separate from quality):** anonymous counts of `audio_generated` per voice (no text) give a "Most used" column on `/arena/` and `/voices/`, clearly labelled as popularity, not quality, and shown only above a minimum count.
- **Not collected:** thumbs up/down on the visitor's own generations. They rate a voice they chose, on different text, so results cannot be compared fairly.

### 1.5 License audit

- **What:** for every model and every voice: license, source dataset, attribution text, commercial use (yes/no/conditions), redistribution, use restrictions (OpenRAIL-M, gate terms), with a link to the primary source and the date we checked.
- **Output:** the "Can I use this voice commercially?" table, a license section on every model page and in the voice directory, and a CI check (`PLAN.md` §5.3).
- **Unique because:** this information is scattered across model cards, dataset licenses and voice folders (e.g. Pocket TTS mixes CC0, CC-BY and CC-BY-NC voices; Phonon mixes Apache-2.0 and CC-BY-NC models). Nobody presents it per voice.

### 1.6 Voice measurements

- **What:** per voice, computed by script from standard passages: speaking rate (words per minute at speed 1.0), median pitch and pitch range, loudness, plus the source's own labels (language, accent, gender as published). No invented adjectives ("warm", "deep") unless they come from a listener panel and are labelled as such.
- **Output:** voice directory filters ("slow speakers for learners", "low-pitched voices") and the voice grids on model pages.

### 1.7 Device compatibility (field data)

- **Lab devices** give the baseline before launch.
- **From launch (backend in `PLAN.md` §5.7):** opt-in anonymous reports from real visitors' runs: model, backend chosen, GPU self-check pass/fail, browser and OS family, measured real-time factor. Never text, never audio. This yields "WebGPU worked on 94% of Chrome-on-Windows runs" type facts that no one else has.

### 1.8 Freshness rules

- Every data block shows "Measured on <date> · method v<n> · raw data".
- Re-run the speed and accuracy labs when a model, runtime (ONNX Runtime, Transformers.js) or browser major version changes; at least every 3 months otherwise.
- A changelog section on `/methodology/` lists model additions, data refreshes and method changes. It is a release log, not a blog.

---

## 2. Site map (revised 2026-12-10: one launch, minimum pages)

**Rule:** a page exists only if it has its own search intent with real demand (Appendix A) **and** a different job from every other page. Everything else becomes a section, a filter or an anchor on an existing page. The whole site launches at once; there are no phases.

```
/                                  Tool (English)                                  1
/de/ /es/ /pt/ /fr/                Tool, fully localized                           4
/models/kokoro/                    Model pages (voices listed and playable here)   6
/models/piper/
/models/pocket-tts/
/models/kittentts/
/models/supertonic/
/models/phonon/
/voices/                           Every voice, filterable, playable               1
/spanish-text-to-speech/           Language pages, in English                      5
/japanese-text-to-speech/
/chinese-text-to-speech/
/french-text-to-speech/
/hindi-text-to-speech/
/arena/                      Rankings + vote + tricky text + device guide    1
/licenses/                         "Can I use it commercially?"                    1
/robot-voice-generator/            Task tools                                      5
/read-pdf-aloud/
/pronunciation/
/audiobook-maker/
/voice-over-generator/
/methodology/                      Methods + raw data downloads + changelog        1
/about/  /privacy/  /terms/        Trust and legal                                 3
                                                                          Total: 28
```

Source code: linked to the repository from the footer, no page needed. Not counted: 404 page, sitemap, `/api/` endpoints, audio sample files.

### 2.1 What was merged, and why

| Was planned | Now | Reason |
|---|---|---|
| ~175–295 individual voice pages | **Voices listed on each model page** (with an anchor per voice, e.g. `/models/kokoro/#af_heart`) **plus one `/voices/` directory** | Per-voice demand is small and often not ours: "adam voice" (720) mostly means the ElevenLabs voice; "text to speech eric" is 260. "kokoro voices" (1,300) and "tts voices" (2,900) are each one search, best answered by one page with every voice playable. 170+ near-identical pages would also risk being judged thin. If Search Console later shows real demand for a single voice, give that voice its own page then |
| Per-language leaderboards (10), `/vote/`, `/devices/`, `/tricky-text/` | **Sections and filters of `/arena/`** | None has its own search demand; together they make the leaderboard the one strong, linkable page for "tts leaderboard", "best open source tts", "open source tts", "local tts", "tts arena" |
| 7 license explainer pages | **Sections of `/licenses/`** | No measured demand per license |
| Text to MP3 tool | **Homepage** (MP3/WAV download is a homepage feature; title mentions MP3) | Same job as the homepage; "text to speech mp3" (1,300) and "download" (1,600) fit there |
| Pronunciation per language (8) | **One `/pronunciation/` with a language picker** | Per-language demand is 320–480 each; the main term is "pronunciation generator" (2,900) |
| Developers hub + 8 pages | **"Run it yourself" section on each model page** | No measured demand |
| Language hub + 20 language pages | **5 English language pages** where demand is at least about 500/month **and** a model passes the listen test | Below that, the homepage language picker serves the need |
| Localized `/hi/`, `/it/`, `/ja/` | **Hindi as an English page**; Italian and Japanese localized pages dropped | India searches in English ("text to speech hindi" 9,900, "hindi text to speech" 5,400), so a Hindi-script UI page would miss them. Italian and Japanese native searches were not measured; add only if data supports it |
| eSpeak NG model page | **`/robot-voice-generator/`** | Nobody searches for eSpeak by name in volume; the robot voice tool is its page |
| `/data/`, `/changelog/`, `/source/` | **Sections of `/methodology/`**, footer link to the repository | Trust content, no search demand |

### 2.2 Keyword map (every major search, one owner page)

| Page | Primary searches (monthly volume, country) | Also covers |
|---|---|---|
| `/` | text to speech free online / free tts 40,500 · free text to speech 18,100 · text to speech online 5,400 (US) | text to speech mp3 1,300 · download 1,600 · no sign up 110 (+143%) · unlimited 210 · no limit 140 · male/female/british voice (filters) |
| `/de/` | text vorlesen lassen 6,600 · ki stimme generator 3,600 · text zu sprache 1,900 (DE) | text to speech deutsch 880 · sprachausgabe 590 · vorlesefunktion 590 · text in sprache umwandeln 590 |
| `/es/` | texto a voz 5,400 · texto a audio 1,300 · leer texto en voz alta 1,300 (ES) | generador de voz ia 1,000 · texto a voz gratis 880 · pasar texto a voz 720 · voz ia gratis 720 |
| `/pt/` | texto para voz 5,400 · texto em voz 5,400 · gerador de voz ia 3,600 (BR) | texto para audio 1,900 · converter texto em audio 1,600 · narrador de texto 1,600 |
| `/fr/` | synthèse vocale 1,300 · générateur de voix ia 880 (FR) | texte en audio 590 · texte en voix 390 · lire un texte à voix haute 210 |
| `/models/kokoro/` | kokoro tts 2,900 (US) + 2,400 (IN) · kokoro voices 1,300 (+805%) | kokoro 82m, kokoro tts online |
| `/models/piper/` | piper tts 1,900 | piper voices, piper text to speech 210 |
| `/models/pocket-tts/` | pocket tts 720 | kyutai tts |
| `/models/kittentts/` | kitten tts 390 | kittentts |
| `/models/supertonic/` | supertonic tts 140 | supertonic 3 |
| `/models/phonon/` | phonon tts (not measured; new model) | |
| `/voices/` | tts voices 2,900 | ai voices, voice names, male voice tts 110 |
| `/spanish-text-to-speech/` | spanish text to speech 1,300 · text to speech in spanish 880 (US) | spanish pronunciation 480 (links to `/pronunciation/`) |
| `/japanese-text-to-speech/` | japanese text to speech / japanese tts 1,000 (US) | japanese text to voice |
| `/chinese-text-to-speech/` | chinese tts 720 (US) | chinese to speech 590 |
| `/french-text-to-speech/` | french text to speech 480 (US) | |
| `/hindi-text-to-speech/` | text to speech hindi 9,900 · hindi text to speech 5,400 · hindi voice generator 1,600 (IN) | ai voice generator hindi 1,000 |
| `/arena/` | tts arena 320 · tts leaderboard 210 (+86%) · open source tts 320 · open source text to speech 320 | best open source tts 90 (+180%) · local tts 170 (+191%) · best tts model · offline tts 40 |
| `/licenses/` | text to speech commercial use | royalty free text to speech, "can I use … on YouTube" |
| `/robot-voice-generator/` | robot voice generator 6,600 (difficulty 1) | text to speech robot voice 720 · robotic voice text to speech 1,300 · text to robot speech online 1,300 |
| `/read-pdf-aloud/` | read aloud pdf 3,600 | pdf to audio 1,000 · read pdf text to speech 1,000 · text to speech pdf reader 720 |
| `/pronunciation/` | pronunciation generator 2,900 | spanish/french pronunciation generator 480/320 |
| `/audiobook-maker/` | audiobook maker 480 | ebook to audiobook 110 · epub to mp3 90 |
| `/voice-over-generator/` | free voice over 1,000 · voice over generator 880 | ai narrator |

**Deliberately not targeted:** brand searches for other products (speechify, natural reader, ttsmaker, elevenlabs: no "alternative" pages at launch), character voices (Microsoft Sam, Stephen Hawking, GoAnimate), platform features (Discord, Twitch, TikTok, CapCut TTS), speech-to-text searches, Tamil/Telugu/Bengali/Marathi (no model that passes a listen test; robotic eSpeak only, see §8), Chatterbox/XTTS/Orpheus/Coqui (not offered on the site, so a page would be thin).

---

## 3. Page contents

### 3.1 Home (`/`): the tool

- **Above the fold:** text box with sample text, voice picker (default chosen from browser language), Play, Download MP3/WAV. One line: "Runs on your device. Your text is never uploaded by us."
- **Voice picker filters** (language, accent, male/female as published, commercial use OK) cover "male voice", "british voice" style searches without separate pages.
- **Below the tool:** three measured facts from §1 (real numbers only), links to leaderboard, voices, licenses, tools.
- **Ads:** below the tool and in the sidebar on desktop; never between the text box and Play.

### 3.2 Localized tools (`/de/`, `/es/`, `/pt/`, `/fr/`)

- Whole UI translated and reviewed by a native speaker; title and H1 use the main native search (e.g. Brazil: "Texto para voz grátis, sem cadastro, no seu navegador").
- Default voices: the ones our listener panel rated best for that language.
- Below the tool: the language's coverage and accuracy table (§1.2, §1.4) and its tricky-text examples (§1.3), in that language.
- `hreflang` between `/`, `/de/`, `/es/`, `/pt/`, `/fr/` (`x-default` → `/`).
- Spanish defaults: check Mexico and other Latin American volumes before choosing a dialect (§8).

### 3.3 Model pages (`/models/<model>/`)

In order:
1. **Try it:** the tool, preset to this model.
2. **Verdict** (3 lines, from the data): best for, not for, runs well on.
3. **All voices of this model:** a grid with a play button per voice (pre-rendered samples), language, accent, speaking rate and pitch (§1.6), quality grade where the author publishes one (Kokoro's A–F, labelled as the author's), commercial-use badge; each voice has an anchor (`#af_heart`) so it can be linked and searched within the page. This section is what ranks for "kokoro voices".
4. **Speed** by device and backend (§1.1).
5. **Accuracy** by category and the tricky-text row (§1.2–1.3).
6. **Languages**, size per variant, memory, browser support, device reports (§1.7).
7. **License** box (§1.5).
8. **Status:** upstream maintained or archived, version and pinned revision, date checked.
9. **Run it yourself:** minimal code for developers, package versions, link to our GPL adapter source.

### 3.4 Voices (`/voices/`)

One page with every voice from every model: filters (language, accent, gender as published, model, commercial use, speaking rate, pitch, download size), play buttons, sort by listener preference (§1.4). Each row links to the voice's anchor on its model page and to "Use this voice" in the tool. Voice names that collide with commercial voices (e.g. "Adam") are shown as "<Voice> (<Model>)", never implying they are the commercial voice.

### 3.5 Language pages (5, in English)

Spanish, Japanese, Chinese, French, Hindi. Each: the tool preset to the language; which models and voices cover it, ranked by our accuracy and listener data; known weaknesses (e.g. "model X reads numbers in English"); tricky-text examples in that language; dialects and accents covered. Only published if at least one model passes the language's listen test; otherwise the page waits.

### 3.6 Arena and leaderboard (`/arena/`)

Decided 2026-12-10 (replaces `/arena/`; same page count). The single home for all comparison and community data, built as a **TTS arena**: blind battles at the top, rankings below. Design: `docs/DESIGN.md` §6.4.
- **Battle (top of page):** two anonymous voices from different models read the same text; the visitor votes (A better / Tie / Both bad / B better); identities are revealed after the vote; "New battle". Modes: **Quick battle** (default: pre-recorded clips of about 30 curated sentences per language across categories, instant, no download) and **Your text** (visitor's own text generated live in their browser; shows the download needed first, e.g. "needs 2 models, 340 MB, once"; prefers models already downloaded). **Side by side** (visitor picks both models) is available but not counted. No server-side generation (privacy promise, cost, and it is our difference from the Hugging Face TTS Arena).
- **Ratings:** Bradley-Terry (Elo-style) scores with 95% confidence intervals from bootstrapping, per language and per text category; vote counts; a model appears only above the publishing threshold (`PLAN.md` §5.7). Votes from Voice Match (`docs/DESIGN.md` §6.13) feed the same ratings. Live total vote counter.
- **Ranking table:** model, languages, download size, time to first audio and real-time factor (low-end and mid-range devices), WER overall and by category, listener preference, license. Filters: language, "runs on phones", "commercial use OK". This replaces per-language leaderboard pages.
- **Tricky text:** the side-by-side audio grid (§1.3).
- **Device guide:** which models work on which browsers and devices (§1.7).
- `Dataset` structured data; CSV download link to `/methodology/#data`.

### 3.7 Licenses (`/licenses/`)

One row per voice (commercial use yes/no/conditions, attribution text to copy, source, date checked), then short plain-language sections per license (Apache-2.0, CC-BY-4.0, CC0, OpenRAIL-M, MIT, GPL-3.0 for our code), each "not legal advice" with a link to the primary text.

### 3.8 Task tools (5)

Each must do a job the homepage cannot.

| Page | What makes it a real tool |
|---|---|
| `/robot-voice-generator/` | eSpeak NG (GPL, tiny, 100+ languages) plus pitch, speed and Web Audio effects (ring modulation, bit-crush, echo). Never named after a real person's voice |
| `/read-pdf-aloud/` | PDF text extraction in the browser (pdf.js, Apache-2.0), sentence highlighting while reading, skip headers and footers, MP3 export; the file never leaves the device |
| `/pronunciation/` | Type a word, hear it slow and normal in several voices and accents, see the phonemes (IPA), repeat button; language picker |
| `/audiobook-maker/` | EPUB and long text import, chapter detection, one MP3 per chapter, resumable long jobs |
| `/voice-over-generator/` | Script with per-line voice and pauses, timing preview, export for video editors; commercial-use filter on by default |

### 3.9 Trust pages

- `/methodology/`: every lab's protocol, device panel, test sets, scripts, method versions, **raw data downloads (CC-BY-4.0)** and the changelog of data refreshes and model additions.
- `/about/`: who runs it, why, independence (no payments from model authors), link to the source code.
- `/privacy/`: on-device processing, every field the backend stores (`PLAN.md` §5.7), the ad network used, analytics events (never text).
- `/terms/`: use of the site and generated audio; points to each voice's license.

---

## 4. How each page is built (no hand-written filler)

- **Generated from data:** model, voices, language, leaderboard and license pages render from `registry/models.json` plus `data/**.json` at build time; rerunning a lab updates every affected page.
- **Hand-written parts are short and specific:** 3-line verdicts per model and language, tool instructions, method notes. No intros, no padding.
- **Pre-rendered audio:** every sample is a static MP3 from `scripts/render-samples.ts`, so pages are useful without downloading a model. About 300 voices × 3 samples + about 30 tricky-text lines × 6 models ≈ 1,100 files, well within Cloudflare's 20,000-file limit; host on R2 if it grows.
- **Quality gate (CI):** every page has a measured data block or a working tool; license block wherever a model or voice appears; "measured on" dates within the refresh rule (§1.8); every page has its own primary search in the keyword map (§2.2).

---

## 5. Launch: everything at once

All 28 pages ship together, with every engine that passed its spike (`PLAN.md` §7 phases become build order, not release dates). Launch checklist:

- [ ] All 6 model pages: engine working, voices pre-rendered, speed and accuracy labs run on the full device panel.
- [ ] Seed listener panel done for English, German, Spanish, Portuguese, French, Japanese, Chinese, Hindi, so the leaderboard and language pages have preference data on day one.
- [ ] Native review of `/de/`, `/es/`, `/pt/`, `/fr/`.
- [ ] Backend (votes, opt-in reports) live with publishing thresholds (`PLAN.md` §5.7).
- [ ] All 5 task tools working end to end on the device panel.
- [ ] Privacy test passing with ads enabled (`PLAN.md` §9.4, §10).
- [ ] Search Console verified, sitemaps submitted, `hreflang` validated.

**If an engine fails its spike**, its model page is dropped and the rest of the launch is unchanged (pages are generated from the registry). If no model passes a language's listen test, that language page waits; the launch does not.

---

## 6. Technical SEO checklist

- Static HTML for every page; the tool island loads after first paint (`PLAN.md` §5.1). Largest Contentful Paint target under 2.0 s on mid-range mobile.
- One canonical per page; `hreflang` across localized tool pages (`x-default` → `/`).
- Structured data: `WebApplication` (tool pages), `Dataset` (leaderboard and the data downloads on `/methodology/`), `AudioObject` (samples). FAQ markup only for questions users actually ask (Search Console queries), never invented.
- One sitemap is enough for 28 pages; submit it in Search Console and check each URL is indexed.
- Titles state the concrete promise and the number: "Kokoro TTS: 54 voices, tested in your browser (speed, accuracy, license)".
- Internal links: every model page → its languages, the voices directory filtered to that model, and its leaderboard row; language pages → the models and voices that speak them; tools → the voices best suited to them (e.g. pronunciation → the slowest clear voices per language); every page → `/licenses/` where voices appear.
- Ads must not push the tool below the fold on mobile, and must not cause layout shift (reserve slot sizes).

---

## 7. Measurement

- Search Console from day one, with a property per localized folder for clean reporting. Track: impressions and clicks per page type; indexing per sitemap.
- Analytics (if any, `PLAN.md` §16.9): page views and tool events only (model loaded, audio generated, download), **never the text**. Checked by the privacy test in `PLAN.md` §9.4.
- 3-month targets (set after launch, from real baselines): all 28 pages indexed; top-10 positions for at least 3 model-name searches; robot voice tool top-10; first localized page top-10 in its country.
- Monthly review: which page types earn impressions; double down on the type that works, prune pages with no impressions after 6 months (merge or improve, do not leave them).

---

## 8. Open items and decisions

1. ~~Name and domain.~~ Decided: OpenTTS, `opentts.app` (`PLAN.md` §12).
2. ~~Small backend for votes and device reports?~~ **Decided: build from the start** (`PLAN.md` §5.7).
3. **eSpeak NG as an engine** (for the robot voice tool and as the labelled fallback for languages with no neural model). GPL-3.0, compatible with our license; tiny; 100+ languages. Recommendation: add to `PLAN.md` §4 Tier B.
4. **Indic languages beyond Hindi** (Tamil, Telugu, Bengali, Marathi: about 7,000 searches a month combined in India): research a permissively licensed, browser-sized model. Unknown whether one exists.
5. **Native reviewers** for German, Spanish, Portuguese, French UI and listen tests: who?
6. **Spanish markets:** pull Mexico, Argentina, Colombia and US-Spanish volumes before choosing a Spanish dialect for defaults.
7. **Not measured yet:** comparison searches ("kokoro vs piper"), developer searches ("kokoro js", "piper wasm"), Japanese and Italian native searches. Pull these before building those pages.

---

## Appendix A: Keyword data (DataForSEO, 2026-12-10)

Monthly search volume (12-month average), difficulty (Labs, 0–100; "–" = not reported), trend where notable. US / English unless noted.

**Head terms (long-term only)**

| Search | Volume | Difficulty |
|---|---|---|
| text to speech | 301,000 | 79 |
| speechify (brand) | 135,000 | 32 |
| ai voice generator | 60,500 | – |
| tts | 49,500 | – |
| read aloud | 49,500 | 47 |
| text to speech free online / free tts | 40,500 | 54 |
| natural reader (brand) | 27,100 | 21 |
| free text to speech | 18,100 | 63 |
| ai text to speech | 12,100 | 64 |
| text to speech app | 9,900 | 45 |
| ttsmaker (brand) | 8,100 | – |
| free ai voice generator | 8,100 | – |
| text to speech online | 5,400 | – |

**Our core audience (open source, local, models, voices)**

| Search | Volume | Difficulty | Trend |
|---|---|---|---|
| kokoro tts | 2,900 | 54 | +89% yoy (India +190%) |
| tts voices | 2,900 | 63 | flat |
| piper tts | 1,900 | 33 | +19% |
| kokoro voices | 1,300 | 40 | +805% |
| chatterbox tts | 1,300 | 27 | flat |
| coqui tts | 1,000 | 29 | −83% (project dead) |
| pocket tts | 720 | 32 | new in 2026 |
| xtts v2 | 720 | 11 | −56% |
| adam voice | 720 | – | +81% |
| kitten tts | 390 | 40 | +85% |
| orpheus tts | 390 | 20 | −64% |
| open source tts | 320 | 26 | +22% |
| open source text to speech | 320 | 18 | flat |
| tts arena | 320 | 40 | −19% |
| text to speech eric | 260 | – | |
| tts leaderboard | 210 | 51 | +86% (CPC $29) |
| local tts | 170 | 3 | +191% |
| supertonic tts | 140 | 19 | |
| best open source tts | 90 | 10 | +180% |
| offline tts | 40 | – | |

**Practical tasks**

| Search | Volume | Difficulty |
|---|---|---|
| robot voice generator | 6,600 | 1 |
| read aloud pdf | 3,600 | 13 |
| pronunciation generator | 2,900 | 24 |
| text to speech download | 1,600 | – |
| text to speech mp3 | 1,300 | – |
| robotic voice text to speech | 1,300 | 1 |
| text to robot speech online | 1,300 | 16 |
| pdf to audio | 1,000 | 2 |
| read pdf text to speech | 1,000 | 31 |
| free voice over | 1,000 | 40 |
| voice over generator | 880 | 46 |
| ssml | 880 | 64 |
| text to speech robot voice | 720 | 8 |
| text to speech pdf reader | 720 | 31 |
| audiobook maker | 480 | 6 |
| elevenlabs alternative | 480 | – |
| text to speech for dyslexia | 320 | – |
| british voice generator | 210 | 1 |
| unlimited text to speech | 210 | 35 |
| text to speech no limit | 140 | 25 |
| text to speech no sign up | 110 | 37 (+143% yoy) |
| ebook to audiobook | 110 | 11 |
| male voice text to speech | 110 | 36 |
| epub to mp3 | 90 | – |
| text to speech wav | 90 | 50 |

**Languages (US, English-language searches)**

spanish text to speech 1,300 · japanese text to speech 1,000 · text to speech in spanish 880 (5) · farsi text to speech 720 · chinese tts 720 · french text to speech 480 · spanish pronunciation generator 480 · french pronunciation generator 320 (9) · text to speech hindi 110 (12).

**India (English-language searches)**

text to speech 246,000 (75) · ai voice generator 110,000 (59) · text to speech free 60,500 (62) · text to speech hindi 9,900 · hindi text to speech 5,400 · kokoro tts 2,400 · text to speech bengali 2,400 · text to speech telugu 1,900 · hindi voice generator 1,600 (3) · text to speech tamil 1,600 (8) · text to speech marathi 1,300 · ai voice generator hindi 1,000. CPC about $0.25.

**Germany, Brazil, Spain, France:** see the table in §3.2. Each country's English "text to speech" is also searched (Germany 18,100, Brazil 12,100, France 9,900, Spain 5,400) but with difficulty 78–94.

**Competitor observations (DataForSEO Labs)**

- offlinetts.com (US): 446 ranking keywords, about 230 estimated visits a month; best pages are per-voice (`/voice/am-eric/` #4), per-language (`/tts/japanese/` #9), per-engine (`/app/piper/` #8, kitten #5, pocket #9) and a leaderboard post (#13–#16). Much of its other traffic comes from unrelated audio tools (BPM finder, bass boost).
- ttsmaker.com (US): homepage about 9,840 of about 9,950 visits; blog posts under 5 each.
- Model-name results (US): GitHub, Hugging Face and Reddit take #1–#4; Modal.com ranks #3–#5 for "open source" searches with a comparison article.
- India language results: voicemaker.in #1–#2, crikk.com #1–#3, ElevenLabs #2, sarvam.ai #4.
- Brazil: ElevenLabs #1, Canva #1–#2, ttsmaker #3.
- The live results-page API timed out (as in the first research pass); positions come from DataForSEO Labs' stored data.
