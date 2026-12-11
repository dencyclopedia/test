# OpenTTS — Implementation Plan

**Name: OpenTTS, domain `opentts.app`** (decided by the owner 2026-12-10, aware of the `opentts.ai` product; see section 12).
**One line:** Every open-source text-to-speech model under one roof. Pick a model, pick a voice, tune the settings, hear it in your browser. Nothing is uploaded and nothing costs anything per use.
**Status of this document:** planning, written 2026-12-10 and revised the same day after a research pass (summary below). Nothing is built yet. The repository `dencyclopedia/opentts` holds only the plans.
**Building it:** start with `CLAUDE.md`, then `STATUS.md` and the step-by-step `docs/BUILD.md`. Design, SEO and ads specs: `docs/DESIGN.md`, `docs/SEO.md`, `docs/ADS.md`.

How to read the confidence tags used below:

- **[Verified]** I read it in the audiobook-tools source, or on a primary page, in this session.
- **[Search]** It came from a search snippet or a third-party page. Reasonable, but re-check before depending on it.
- **[Unverified]** From memory or inference. Treat as a hypothesis and test it.

---

## 0. Research update (2026-12-10): what changed

A second pass re-checked the plan's [Search] and [Unverified] claims against primary pages. The changes, most important first:

1. **The name collides with a live product.** `opentts.ai` (registered 2025-03-21) is an active text-to-speech site branded "OpenTTS", offering Web Speech voices free and OpenAI TTS as premium, with an API "coming soon". The older `synesthesiam/opentts` project (MIT) was archived on 2025-10-06. `opentts.app`, `opentts.dev` and `opentts.io` returned "not found" from RDAP on 2026-12-10, so they look unregistered. The trademark risk is higher than assumed: see 12 and 16.
2. **A direct competitor already exists.** offlinetts.com runs Kokoro, Kitten, Piper, Supertonic and Pocket in the browser: 117 voice entries in 32 languages, plus voice cloning and about 31 audio tools. TTSLab and a browser TTS benchmark (`ngelik/tts-bench`) also exist. Our edge has to be openness (GPL source), per-voice license transparency, independently measured quality and speed, and breadth. Being first is no longer one of them (new 1.5).
3. **KittenTTS 2 was wrongly excluded.** Its small models (pico 7M, nano 17M, mini 82M) are **Apache-2.0, including voice packs and G2P files**, and cover 8 to 16 languages with up to 118 voices. Only the 1.7B full model uses the restrictive Stellon Labs license (4.1, 4.4).
4. **Supertonic is now Supertonic 3, and upstream is archived.** It has 99M parameters and **31 languages**. The repository was archived on 2026-09-09 with no further updates or security patches. It is still the best Phase 1 proof (official web example), but we own it from now on (4.1, 15).
5. **New Tier A candidate: Phonon 31m** (Gradium, 2026-10-20). English, 37 voices, 64 MB, Apache-2.0, with WebGPU and WASM. Its 40m siblings are non-commercial and excluded.
6. **sherpa-onnx WASM is confirmed to run seven TTS families**: VITS/Piper, Matcha, ZipVoice, Pocket, Kitten, Supertonic and Kokoro (multi-language). But its demo packs the model into the build. Runtime loading is the spike that decides whether one engine can replace several adapters (4.2, 7).
7. **Pocket TTS voices are partly non-commercial.** The `expresso` and `ears` voice sets are CC-BY-NC. The others are CC0 or CC-BY. The best browser port is CPU-only and "several times slower" single-threaded.
8. **The single-thread cost is real.** ONNX Runtime Web drops to 1 thread when the page is not cross-origin isolated. **Decided:** no isolation anywhere, ads on every page; prefer models that run well single-threaded or on WebGPU (5.5).
9. **Hosting numbers are confirmed.** Cloudflare caps a static asset at 25 MiB, and allows 20,000 files on the free plan or 100,000 on paid. R2 gives 10 GB-month, 1M Class A and 10M Class B operations free each month, and egress is free. Standard storage rises from $0.015 to $0.0185 per GB-month for new pay-as-you-go accounts from 2027-01-01. Storage cost is a minor risk, not a major one (8).
10. **WebGPU now ships in all major engines**: Chrome/Edge, Safari 26 (including iOS and iPadOS), and Firefox 141 on Windows and 145 on Apple-silicon macOS. Firefox on Linux, Android and Intel Macs is still in progress [Search, late-2025 sources]. iPhones are now a WebGPU target (9.3).
11. **MP3 export:** every practical browser MP3 encoder is LAME, which is LGPL. LGPL is compatible with GPL-3.0, so this is no obstacle (5.6).
12. **Chatterbox was not "retired".** Resemble keeps it open under "Voice AI Research" but no longer sells it. An official ONNX release exists.

---

## 1. What we are building

### 1.1 Product

A static website where a visitor can:

1. Choose a TTS **model** (Kokoro, Supertonic, KittenTTS, Pocket TTS, Piper voices, and more over time).
2. Choose a **voice** (and language, where the model supports several).
3. Adjust the **settings** that model exposes (speed, and others per model).
4. Type or paste text, press play, and hear it immediately, then download it as WAV or MP3.

All inference runs on the visitor's device (WebGPU, falling back to WASM). There is no inference server, so a visitor's usage costs us nothing. The only running costs are static hosting and storage of the model files.

### 1.2 Goals

- **Breadth:** the widest honest catalogue of open-source TTS that actually runs in a browser.
- **Zero marginal cost:** no GPUs, no per-request API bills, no server-side inference in the core product.
- **Privacy:** the text never leaves the device. This is a feature we can state plainly on the page.
- **Transparency:** every model shows its license, source, size, and what device it needs.
- **Extensibility:** adding a model means adding one adapter and one registry entry, not rewriting the app.

### 1.3 Non-goals (for now)

- Server-side or hosted inference in the core product.
- Voice cloning as a headline feature (some models support it; see 6.4 on the risks before exposing it).
- Models too heavy for a typical visitor's device. They may become an opt-in tier later, not a launch goal.
- Accounts or sync. (A small backend **is** in scope from the start, but only for listening votes and opt-in device reports, never for text or audio: see 5.7.)
- A paid API. Mentioned as a later option in section 14, not planned work.

### 1.4 Relationship to audiobook.tools

This is a **separate project and repository**, on purpose.

- audiobook.tools has a hard rule: no GPL code. [Verified: its `CLAUDE.md`]
- OpenTTS is planned as GPL-3.0 so that eSpeak NG and Piper become usable. See section 3.
- The two projects must not share code in either direction. Reading audiobook-tools to understand a pattern is fine. Copying its files into this repo is a licensing decision to make deliberately, with the owner's authority over both code bases (see 3.4).
- Linking between the two sites is fine.

### 1.5 Competitive landscape (new, 2026-12-10)

| Competitor | What it is | What it means for us |
|---|---|---|
| **offlinetts.com** | In-browser TTS with five engines (Kokoro, Kitten, Piper, Supertonic, Pocket): 117 voice entries (presets and styles, not distinct speakers) in 32 languages. Also a voice maker with blending and cloning, speech-to-text, and about 31 audio and document tools. "100% On-Device" [Verified: its voice library page] | The closest match to our concept, already live. We cannot win on "first" or on raw model count alone |
| **opentts.ai** ("OpenTTS") | Web Speech API voices free, OpenAI `gpt-4o-mini-tts` as premium; API, batch and cloning "coming soon" [Verified: home page] | Not open source and not on-device, but **it uses our working name**. See 12 |
| **TTSLab** | In-browser TTS lab and voice agent (Kokoro, Piper, SpeechT5), MIT [Search] | A developer-facing demo more than a product |
| **`ngelik/tts-bench`** | Reproducible browser-only TTS benchmarks in Chrome, CPU/WASM and WebGPU [Search] | A possible partner or data source for our measured speed numbers; check its license before reusing data |

**How we stand apart** (each must be true, not just claimed):

1. **Fully open source (GPL-3.0)**, with a visible Source link. None of the products above publishes its source, as far as I could see. TTSLab is the exception, but it is not a consumer product.
2. **License transparency per voice**: every model and voice shows its license, attribution and commercial-use status, generated from the registry. offlinetts has a "Sources and rights" section; compare its depth before claiming to be better.
3. **Measured, not claimed**: our own time-to-first-audio and real-time-factor numbers per device class, plus round-trip word-error-rate per model, published on the model pages.
4. **Breadth that is honest**: count distinct speakers and languages tested by a listener, not presets.
5. **No accounts and no premium upsell** in the core product.


---

## 2. What the existing Kokoro implementation teaches us

Source: `dencyclopedia/audiobook-tools`. I read `src/workers/kokoro.worker.ts`, `src/engine/kokoro-client.ts` and `src/engine/voices.ts`, and the project docs. I did **not** read `g2p.ts`, `voice-check.ts` or the UI islands in full. [Verified for the three files read]

Patterns worth reproducing (as design, with our own code):

| Pattern | What it does | Why it matters here |
|---|---|---|
| One Web Worker per engine, with a typed message protocol | `load`, `speak`, `phonemize`, `cancel`, replies `progress`, `loaded`, `chunk`, `done`, `error` | Becomes our generic adapter protocol |
| Streaming by chunk | Text is split into sentences; each chunk's audio is posted back as a transferable `Float32Array` (24 kHz mono) | Instant first audio; low memory |
| Cancellation | A `cancel` message; the worker stops after its current chunk | Needed for a responsive UI |
| Device selection | WebGPU (fp32) if an adapter exists, else WASM (q8) | Same for every ONNX engine |
| **GPU self-check** | After a WebGPU load, synthesize a test sentence and score the audio. If it is noise, discard the GPU model and restart on the CPU. The failure is remembered per model revision in `localStorage` so the next visit does not re-download a large GPU model | **Important and non-obvious.** Some GPUs/drivers produce noise. Every WebGPU engine here needs this |
| Worker replacement | If the GPU run is stuck, terminate the whole worker and start a CPU-only one (a hung GPU run can block a WASM model in the same worker) | Same |
| Pinned model revisions | Models load from Hugging Face at a pinned commit | Reproducibility; we go further and self-host (section 8) |
| Cache Storage for voice files | Small per-voice files cached in `caches` | Same |
| One job at a time, in order | Speech jobs are serialized | Same, per engine |

Things in that code that are **specific to Kokoro** and must not leak into the generic layer:

- The 510 × 256 voice "style table" and `min(tokens − 2, 509)` row selection.
- Voice blending by averaging style tables.
- The phonemizer and the 24 kHz sample rate (the sample rate must come from the adapter, not be assumed).

---

## 3. Licensing strategy

This section is orientation, **not legal advice**. Get a short review from a lawyer who knows open-source licensing before launch.

### 3.1 Decision

OpenTTS is released under **GPL-3.0** (not AGPL), as a fully open-source project.

Why:

- It unlocks eSpeak NG as a phonemizer, the maintained Piper engine (`piper1-gpl`, GPL-3.0-or-later per one source [Search]), and `kokoro-js` as-is.
- The stated purpose, "every open-source TTS under one roof", fits an open-source project naturally.
- GPL does not forbid ads or commercial use. [Search/General knowledge]

### 3.2 What GPL requires in practice

- JavaScript/WASM sent to the browser counts as distribution. If GPL code is combined with ours, the combined app's source must be available under GPL.
- Therefore: publish the source, ship a `LICENSE` file, keep license notices, and show a visible "Source" link and license notice on the site.
- Plain GPL has **no network-use clause**: running GPL software on our own server (a future API) does not by itself require releasing that server's source. AGPL would. A client SDK that bundles GPL code would be distribution again.

### 3.3 Model weights are separate from code licenses

- The engine's license does not change the weights' license. Each model and each **voice** has its own terms.
- Because we may run ads, **non-commercial** weights or voices must not be offered. Examples seen: XTTS-v2 (CPML, non-commercial), Fish Audio, VibeVoice, Higgs, Voxtral, F5-TTS, MMS-TTS [Search / Unverified for MMS-TTS and F5]. Confirmed in the 2026-12-10 pass: Phonon 40m (CC BY-NC), Pocket TTS `expresso`/`ears` voices (CC-BY-NC) and KittenTTS 2 full (Stellon Labs Community License, with a USD 1M revenue/funding ceiling) [Verified]. The pattern is that **one family can mix permissive and non-commercial members**. License checks must therefore be per model variant and per voice, never per family.
- Some licenses need attribution (Pocket TTS weights are CC-BY-4.0 [Verified: model card]). Some have use restrictions (Supertonic weights are OpenRAIL-M [Verified: model card]). Some sit behind a gate with its own terms (Pocket TTS's prohibited-use conditions [Verified]).
- Every registry entry therefore carries: license id, license URL, attribution text, `commercialUse` flag, and a `restrictions` note. The UI shows these. A build step fails if a model has no license data.

### 3.4 Things to settle before writing code

1. **Does GPL-3.0 combine cleanly with every dependency we plan to ship?** Apache-2.0 and MIT are generally compatible with GPL-3.0. OpenRAIL-M applies to *weights* (data), not code, but its use restrictions should be reviewed by a lawyer.
2. **Separate-program question:** loading eSpeak as a separate WASM module that only exchanges messages may or may not count as a "combined work". This decides how isolated the rest of our code can be. Ask counsel; if we simply release everything under GPL-3.0 the question is moot.
3. **Contributor policy.** Accepting outside contributions under GPL-3.0 limits any later relicensing. Decide on a DCO/CLA stance before accepting PRs.
4. **Trademarks.** Check "OpenTTS" and "FreeTTS" before committing to a name (see section 12).

---

## 4. Model catalogue

Sources: model cards, repositories and web searches. Most rows were re-checked against primary pages on 2026-12-10 (see the research update at the top). Re-verify each row during its spike (section 9.1). Sizes are approximate.

### 4.1 Tier A: build first

| Model | Params / size | License | Browser path | Languages | Known conditions |
|---|---|---|---|---|---|
| **Kokoro-82M** (v1.0) | 82M; about 80 MB (q8) to 327 MB (fp32) [Verified: audiobook-tools comments] | Apache-2.0 [Verified: HF model card] | Transformers.js / `kokoro-js` (Apache-2.0), dtypes fp32, fp16, q8, q4, q4f16; WebGPU recommended with fp32 [Search: kokoro-js README] | **54 voices over 9 language codes**: US English 20, UK English 8, Mandarin 8, Japanese 5, Hindi 4, Spanish 3, Brazilian Portuguese 3, Italian 2, French 1 [Verified: `VOICES.md`] | Voices carry quality grades (A for `af_heart` down to F+); French has a single B- voice, and the card warns that non-English quality may be limited by weak G2P. Best at about 100–200 tokens per call. Japanese and Chinese need extra G2P [Search] |
| **Supertonic 3** | about 99M [Verified: repo + model card] | Code MIT, weights OpenRAIL-M [Verified] | Official `web/` example, `onnxruntime-web`, WebGPU/WASM [Verified: archived repo]. sherpa-onnx WASM also supports it (`modelType` 7) [Verified: sherpa-onnx source] | **31 languages**: en, ko, ja, ar, bg, cs, da, de, el, es, et, fi, fr, hi, hr, hu, id, it, lt, lv, nl, pl, pt, ro, ru, sk, sl, sv, tr, uk, vi [Verified: model card] | **Upstream is archived (repo archived 2026-09-09): "No updates, bug fixes, security patches, or support will be provided."** [Verified]. Weights are frozen, which is fine for a static site, but we must pin, self-host and own any fixes. Fixed preset voice styles only (count not stated on the card). Attribution reportedly "Supertonic 3 © 2026 Supertone Inc." [Search]. OpenRAIL-M use restrictions (no non-consensual impersonation, no undisclosed synthetic content) carry over to us [Search: mirror cards] |
| **KittenTTS 2** (pico / nano / mini) | Pico 7M (4–8 MB per language), Nano 17M (9–17 MB per language), Mini 82M (48–83 MB, one model for all languages) [Verified: model cards] | **Apache-2.0, "the models, voice packs and the bundled G2P files"** [Verified: each model card] | ONNX int8/int4. Official browser SDK `@kittentts/web` (Apache-2.0, ORT Web) lists the 0.8 models only [Verified: repo]; KittenTTS 2 in a browser is **not yet confirmed** | Pico and Nano: 8 languages (en, de, es, it, pt-BR, ru, hi, fr). Mini: 16 (adds da, fi, ja, ko, nl, sv, sw, tr) and 118 voices [Verified: model cards] | **Correction to the earlier plan:** only the 1.7B full `kitten-tts-2` is under the non-permissive Stellon Labs Community License; the small models are Apache-2.0. Spike: does the "bundled G2P" run in JS/WASM, or is it Python-only? |
| **KittenTTS 0.8** (nano / micro / mini) | Nano 15M (25 MB int8 / 56 MB), Micro 40M (41 MB), Mini 80M (80 MB) [Verified: KittenML README] | Apache-2.0 [Search: port READMEs; KittenML says each model repo carries its own license, read it in the spike] | `@kittentts/web` (official) [Verified]; community WebGPU port `kitten-tts-webgpu` (Apache-2.0) [Search]; sherpa-onnx WASM (`modelType` 6) [Verified] | English | Community ports phonemize with eSpeak NG via `phonemizer.js` (GPL, acceptable here). Keep as the tiny English fallback if KittenTTS 2 cannot run in a browser |
| **Phonon 31m** (Gradium), **new** | 31M; 64 MB (q8) [Verified: Gradium blog] | **Apache-2.0** for weights, tokenizer and voices of `phonon-31m-en` [Verified: blog; Search: details] | WebGPU and WASM backends, JS/WASM integration in its README; npm package `phonon-tts` [Search]. Released 2026-10-20 | English, 37 voices | Vendor claims: 1.70% WER vs Kokoro 3.50% on hard text, about 7 ms to first audio on an M5 CPU [Verified: blog, vendor numbers, not independent]. **Only the 31m is permissive**: the 40m models are CC BY-NC (see 4.4) |
| **Pocket TTS** (Kyutai) | 100M; about 125 MB int8 graphs + 11 MB ORT WASM in the leading port, 400 MB fp32 [Search: `pocket-tts-fast` README] | Code MIT; weights CC-BY-4.0 [Verified: model card]. **Voices vary**: `voice-donations`, `voice-zero` CC0; `vctk`, `alba-mackenna`, `cml-tts/fr` CC-BY-4.0; **`expresso` and `ears` CC-BY-NC (non-commercial, exclude)** [Verified: `kyutai/tts-voices`] | Community ports only (no official browser support [Verified]). `pocket-tts-fast` (MIT): ORT Web, **CPU only, no WebGPU**; without cross-origin isolation "the runtime uses 1 thread, which is several times slower" [Search: README]. sherpa-onnx WASM supports it (`modelType` 5) [Verified] | English, French, German, Portuguese, Italian, Spanish; 26 pre-made voices [Verified: model card] | HF repo is **gated** with a prohibited-use section (no impersonation or cloning without consent, no fraud or misinformation) [Verified]. CC-BY permits redistribution with attribution, but the gate's terms are a contract layer: decide in the spike whether self-hosting a mirror honours them. Likely too slow single-threaded: see 5.5 |

### 4.2 Tier B: the large voice catalogue

| Model | Notes |
|---|---|
| **Piper voices** (VITS ONNX) | Hundreds of voices, 30+ languages [Search]. Engine now GPL-3.0-or-later (`OHF-Voice/piper1-gpl`); the original MIT repo was archived October 2025 [Search, consistent across sources]. Phonemizes with eSpeak NG (GPL), acceptable under our GPL decision. Browser ports: `@diffusionstudio/vits-web`, `piper-tts-web` and `@mintplex-labs/piper-tts-web` are MIT; `piper-plus` claims an all-MIT stack with no GPL dependencies [Search: npm pages]. **Voice licenses follow each voice's training dataset**: some are CC-BY (e.g. LibriTTS-based), some reportedly research/non-commercial (e.g. `en_US-lessac`, from Blizzard 2013) and some CC-BY-NC-SA [Search]. Store the license per voice from each voice's own model card and **exclude non-commercial ones**. sherpa-onnx publishes converted Piper models for all Piper voices [Search: sherpa-onnx README] |
| **eSpeak NG** (new, 2026-12-10) | GPL-3.0, formant synthesis: robotic, tiny (a few MB), 100+ languages [Unverified: exact size and language count in its WASM build]. Two jobs: the **robot voice tool** ("robot voice generator" 6,600 US searches a month at difficulty 1, see `SITE-PLAN.md` §3.7) and a clearly labelled fallback for languages no neural model covers (e.g. Tamil, Telugu, Bengali, Marathi). Its phonemizer is already in the stack via Piper/sherpa-onnx; check whether a WASM build also exposes its synthesizer |
| **sherpa-onnx (WASM)** | **Verified in the source on 2026-12-10:** the WASM TTS build supports `modelType` 0 VITS (Piper), 1–3 Matcha, 4 ZipVoice, 5 Pocket, 6 Kitten, 7 Supertonic and 8 Kokoro multi-language. Text frontend: either a `piper-phonemize` WASM bundle (eSpeak-based) or a lexicon; Pocket and Supertonic bring their own. **Caveats:** the demo build packs one model into the Emscripten `.data` file at build time (`--preload-file assets@.`) and starts with 512 MB of WASM memory (`INITIAL_MEMORY=512MB`, growth allowed). `FORCE_FILESYSTEM=1` suggests a model could be written into the virtual file system at runtime instead, which we need; **spike this**. WebGPU support in the WASM build is not established (assume CPU only) [Unverified]. Project license Apache-2.0 [Unverified: read LICENSE]. If runtime model loading works, one sherpa-onnx engine could cover Piper, Matcha, Kitten and possibly Pocket with one adapter, and the per-model ORT adapters are kept only where WebGPU matters (Kokoro, Supertonic, Phonon) |

### 4.3 Tier C: optional or to test

| Model | Status |
|---|---|
| **Chatterbox Turbo** | MIT [Search: Resemble pages]. **Official ONNX release** with fp16, q8, q4 and q4f16 variants, English, 24 kHz [Search: HF `ResembleAI/chatterbox-turbo-ONNX`]. Browser build about 539 MB at q4f16, WebGPU only [Search, from the earlier pass]. Output carries a watermark [Search]. **Correction:** "retired" is too strong. Resemble now says Chatterbox stays "open and free to build on under Voice AI Research" but is no longer sold as a paid product [Search]. Heavy: gate behind a GPU capability check, opt-in. Chatterbox Nano has only a community ONNX port that ran on WebGPU on one tested machine [Search] |
| **Matcha-TTS** | Available through sherpa-onnx WASM (`modelType` 1–3) [Verified]; existing demos are mainly Chinese and Chinese–English at 16 kHz [Search]. Could fill Chinese coverage |
| **Soprano-80M** | Apache-2.0; community ONNX web build mentioned, **no confirmed browser demo** [Search] |
| **Ming-3.0-tts-tiny** | MIT per one ranking, no independent benchmarks [Search]. A 0.5B GGUF variant appears in a browser benchmark repo (`ngelik/tts-bench`) with WebGPU runs [Search] |
| **MOSS-TTS-Nano** | Mentioned as built for mobile and embedded [Search]; license and browser path unknown |
| **MeloTTS** | MIT, CPU real-time, few languages; browser feasibility unverified [Search] |
| **Web Speech API** | Not a model. The browser's own voices: zero download, any language the OS provides. Useful as a fallback and a language-coverage filler |

### 4.4 Excluded

| Model | Reason |
|---|---|
| XTTS-v2 | CPML, non-commercial [Search] |
| Fish Audio S2-Pro | Research or paid commercial license [Search] |
| VibeVoice | Research and development only per model cards [Search] |
| Higgs TTS 3, Voxtral TTS | Non-commercial [Search] |
| F5-TTS, MMS-TTS | Flagged non-commercial [Search / Unverified] |
| **Phonon 40m** (single-language and multilingual) | CC BY-NC [Verified: Gradium blog] |
| **KittenTTS 2 full (1.7B)** | Stellon Labs Community License: free only below USD 1M annual revenue or total funding, attribution required [Verified: model card]. Also far too large (954 MB packed) |
| **Pocket TTS `expresso` and `ears` voices** | CC-BY-NC [Verified] |
| **Chrome's built-in "Google Natural" voices** (WasmTtsEngine) | Internal to Chrome's Reading mode, not exposed to websites; the voice packs are Google assets not licensed for redistribution [Search] |
| Qwen3-TTS, Orpheus (3B), CosyVoice 3, Dia2 | Permissive or unclear licenses but **too heavy for browsers** (revisit if WebGPU capacity grows) |

---

## 5. Architecture

### 5.1 Shape

- **Static site, built with Astro** (decided by the owner; TypeScript throughout), plus a small API for votes and device reports (5.7). No speech is ever generated or stored on a server. Astro's static output gives us pre-rendered HTML for every model, voice and language page (the SEO plan in section 11 depends on this), while the interactive playground is a single client-side **island**.
  - **Island framework:** React, matching audiobook-tools (Astro + React islands, per its `CLAUDE.md` [Verified]). Preact via an alias is an option if the bundle budget demands it. Record the final choice in Phase 0.
  - **Pages generated from the registry:** `getStaticPaths()` reads `registry/models.json` at build time to emit `/models/<id>/`, `/languages/<code>/` and `/voices/<id>/` pages, so a new registry entry produces its own SEO page automatically.
  - **Workers:** each engine worker is created with `new Worker(new URL('./engine.worker.ts', import.meta.url), { type: 'module' })`, the same pattern audiobook-tools uses in `kokoro-client.ts` [Verified]. Check in the Phase 0 spike that Astro's Vite build bundles module workers and WASM assets correctly (including `onnxruntime-web` WASM files) before relying on it.
  - **Load only when needed:** the playground island uses `client:only="react"` (or `client:visible`) and imports engine code dynamically, so landing and content pages ship almost no JavaScript and the model code loads only after the visitor picks a model.
  - **Deploy:** Cloudflare Workers static assets serving `./dist`, configured the way audiobook-tools does it (`wrangler.jsonc` with `assets.directory: ./dist`, `html_handling: auto-trailing-slash`, `not_found_handling: 404-page`) [Verified]. This is a repository pattern to copy, not code to import.
- **One Web Worker per engine.** Workers are created on demand and terminated on model switch.
- **A model registry** (`models.json`, validated by a schema) drives the entire UI.
- **A thin adapter per engine** implements one TypeScript interface.
- **Weights hosted outside the site bundle** (section 8), because Cloudflare caps single static assets at 25 MiB [Search: Cloudflare docs].

### 5.2 Repository layout (proposed)

**Superseded by the authoritative layout in `docs/BUILD.md`** (no per-voice or `/languages/` pages; see `SITE-PLAN.md` §2).

```
opentts/
  LICENSE                  GPL-3.0 text
  NOTICE.md                third-party licenses and attributions (generated)
  PLAN.md                  this file
  README.md
  package.json / pnpm-lock.yaml
  wrangler.jsonc           Cloudflare deploy config
  registry/
    models.json            the registry (source of truth)
    schema.json            JSON Schema for the registry
  astro.config.mjs
  src/
    pages/                 Astro pages: index, /models/[id], /languages/[code], /voices/[id],
                           /licenses, /about, /privacy (static, generated from the registry)
    layouts/ components/   static Astro components (cards, license badges, sample players)
    islands/
      Playground.tsx       the one interactive island (model picker, voice picker,
                           settings, text area, player); loaded client-side only
    core/
      adapter.ts           the Adapter interface and message types
      engine-client.ts     main-thread wrapper: worker lifecycle, promises, abort
      device.ts            WebGPU/WASM detection and the capability probe
      selfcheck.ts         generic audio sanity check (noise/silence/NaN/length)
      chunker.ts           sentence chunking
      audio/               playback queue, WAV and MP3 encoders
      storage.ts           Cache Storage / OPFS wrapper, quota handling
    engines/
      kokoro/              worker + adapter
      supertonic/
      kitten/
      pocket/
      piper/
      webspeech/
  scripts/
    check-registry.ts      fails the build on missing license data
    render-samples.ts      pre-render a sample per voice (CI artifact)
    fetch-models.ts        download, hash and upload weights to storage
  tests/
    unit/ e2e/ audio/
  docs/
    ADDING-A-MODEL.md
    LICENSES.md
    STATUS.md
```

### 5.3 The registry

**The authoritative schema is `registry/schema.json`** (built in `docs/BUILD.md` step 5; it adds `family`, `pageSlug`, `upstreamStatus`, `hiddenReason`, `source.weightsRepo`, per-voice `languages`, `accent`, `genderAsPublished`, `grade`, `hidden`, `sampleText`, `measured`, and allows `license.id: "per-voice"`). The shape below is the original illustration:

```jsonc
{
  "id": "kokoro-82m",
  "name": "Kokoro",
  "engine": "kokoro",                    // which adapter handles it
  "version": "v1.0",
  "source": { "homepage": "...", "repo": "...", "revision": "<pinned commit>" },
  "weights": [
    { "file": "model_q8.onnx", "url": "<our storage URL>", "bytes": 0, "sha256": "...", "variant": "wasm-q8" },
    { "file": "model_fp32.onnx", "url": "<our storage URL>", "bytes": 0, "sha256": "...", "variant": "webgpu-fp32" }
  ],
  "sampleRate": 24000,
  "device": { "webgpu": "preferred", "wasm": "supported", "minMemoryMB": 1024 },
  "languages": ["en-US", "en-GB"],
  "license": {
    "id": "Apache-2.0", "url": "...", "commercialUse": true,
    "attribution": "...", "restrictions": null
  },
  "settings": [  // optional per setting: "tier": "main" | "advanced" (speed defaults to main), "help": one-line text
    { "key": "speed", "label": "Speed", "type": "range", "min": 0.5, "max": 2, "step": 0.05, "default": 1, "tier": "main" }
  ],
  "voices": [
    {
      "id": "af_heart", "name": "Heart", "language": "en-US", "gender": "female",
      "license": { "id": "...", "commercialUse": true, "attribution": null },
      "sample": "samples/kokoro/af_heart.mp3"
    }
  ],
  "status": "stable"                     // stable | experimental | hidden
}
```

Rules enforced by `check-registry.ts` in CI:

- Every model and every voice has license data; `commercialUse: false` entries are excluded from the production build while ads are enabled.
- Every weight file has a `sha256` and a byte size, and the file at the URL matches.
- Every voice has a sample file.
- `revision` is a full commit hash, never a branch name.

### 5.4 The adapter interface (contract)

The main thread never touches engine internals; it speaks only this protocol (compare section 2):

```ts
interface Adapter {
  // Probe: can this engine run here, and on which device?
  capabilities(): Promise<{ webgpu: boolean; wasm: boolean }>;

  // Download weights (with progress), build the session, run the self-check.
  load(opts: { device: 'webgpu' | 'wasm'; onProgress(loaded: number, total: number): void }): Promise<LoadResult>;

  // Stream audio. Each chunk carries its own sample rate.
  speak(req: { text: string; voiceId: string; settings: Record<string, unknown>; signal: AbortSignal },
        onChunk: (c: { index: number; total: number; text: string; audio: Float32Array; sampleRate: number }) => void): Promise<void>;

  // Optional: engine-specific extras (e.g. phonemize, voice blend)
  extras?: Record<string, (...args: unknown[]) => Promise<unknown>>;

  dispose(): void;
}

type LoadResult =
  | { ok: true; device: 'webgpu' | 'wasm' }
  | { ok: false; reason: 'gpu-selfcheck-failed' | 'download-failed' | 'out-of-memory' | 'unsupported'; detail?: string };
```

Message protocol between client and worker follows audiobook-tools (`id`-tagged request/reply, `progress`, `chunk`, `done`, `error`, `cancel`) but with `sampleRate` on every chunk.

### 5.5 Device and fallback logic

1. Detect WebGPU (`navigator.gpu.requestAdapter()`), memory hints, and mobile.
2. Pick the variant per the registry (`webgpu-fp32` vs `wasm-q8`).
3. After a WebGPU load, run the **self-check** on a fixed test sentence with a timeout (audiobook-tools used 45 s; calibrate our own). Score the audio generically: not silent, not NaN, not clipped, plausible length, not noise-like.
4. On failure: terminate the worker, remember `gpu-failed:<model>:<revision>` in `localStorage`, and relaunch on the CPU.
5. Let the visitor force "Use processor" and "Use graphics card again".
6. **Threads and cross-origin isolation: decided 2026-12-10, no isolation.** Display ads are the main source of revenue, and cross-origin isolation (COOP/COEP headers) breaks most ad scripts. So the whole site, the tool included, runs **without** isolation and shows ads, and WASM runs **single-threaded** (ONNX Runtime Web drops to 1 thread when the page is not `crossOriginIsolated` [Search: ORT docs and source]).
   - Consequences: prefer models that are fast on one CPU thread or on WebGPU (Supertonic 3, KittenTTS, Phonon 31m, Kokoro with WebGPU); mark heavy CPU-only models (Pocket TTS in its current ports, which report single-threaded runs as "several times slower") as "best with a graphics card" or experimental.
   - The speed lab (`SITE-PLAN.md` §1.1) measures every model single-threaded; the UI shows a "may be slow on your device" warning from measured real-time factor.
   - A separate ad-free, cross-origin-isolated "fast mode" page was considered and **set aside for now**. It can be revisited later if measurements show a model we want is unusable single-threaded.

### 5.7 Backend for votes and device reports (decided 2026-12-10: build from the start)

- **Stack:** a Cloudflare Worker (same deployment as the static site) with a D1 database. Two write endpoints and read endpoints for aggregates:
  - `POST /api/vote`: a blind A/B listening result: `{pairId, sentenceId, language, winner, modelA, modelB, voiceA, voiceB, context}` where `context` is `arena-quick`, `arena-own` (arena, `docs/DESIGN.md` §6.4), `match-recorded` or `match-own` (Voice Match on the visitor's own text, generated in their browser; `sentenceId` is null and only a text-length bucket is sent, never the text; `docs/DESIGN.md` §6.13); a round against the visitor's current voice is not sent. Audio for votes is pre-rendered (no model download needed to vote).
  - `POST /api/run-report` (opt-in only): `{model, revision, backend, selfcheckPassed, timeToFirstAudioMs, realTimeFactor, browserFamily, osFamily, deviceClass}`.
  - `GET /api/stats/...`: aggregates only, cached; the build also snapshots them into `data/` so pages stay static.
- **Never stored:** typed text, generated audio, IP addresses, user agents in full, persistent identifiers. A random per-session token in `sessionStorage` limits one vote per pair per session.
- **Abuse control:** Cloudflare Turnstile on the vote form [Unverified: free-tier terms], per-session and per-IP rate limits applied in memory and not logged, and outlier filtering before publishing (e.g. drop sessions that always pick position A).
- **Consent:** run reports are off until the visitor ticks "Share anonymous speed results to improve the device guide". Votes are an explicit action and say what is recorded.
- **Publishing:** results appear on `/arena/` and `/devices/` only after a minimum sample size per cell (for example 200 votes per language pair, 50 runs per browser/model); below that the page shows "not enough data yet" rather than a noisy number.
- **Privacy page** lists every field stored. The privacy test (9.4) also asserts that no request to `/api/` carries text.

### 5.6 Text handling

- Sentence chunker shared by all engines, with per-engine max-token limits supplied by the adapter.
- Normalization (numbers, dates, abbreviations) is **per language**; start with English, document gaps for other languages.
- Streaming playback: queue chunks into an `AudioContext`, start playing at the first chunk.
- Long text: hard cap in v1 (for example 10,000 characters), lifted later with a progress UI and background-safe processing.
- Export: WAV (trivial) and MP3, stitched with a short crossfade or silence at chunk joins. The practical browser MP3 encoders all wrap **LAME, which is LGPL**: `wasm-media-encoders` (MIT wrapper) and `@mediabunny/mp3-encoder` (MPL-2.0 wrapper, LAME 3.100) [Search]. LGPL and MPL-2.0 are both compatible with GPL-3.0, so either works. **Decision (step 6): `wasm-media-encoders`**: no peer dependency, about 133 KB of wasm, imported lazily on first MP3 export. LAME is listed in `NOTICE.md`.

---

## 6. UX plan

### 6.1 Core screen

1. **Model picker:** cards showing name, size to download, device needs, languages, license badge, and a quality/speed hint measured by us, not claimed by model authors.
2. **Voice picker:** filtered by language, with a play-sample button (pre-rendered files, so previewing costs no download).
3. **Settings panel:** generated from the registry's `settings` schema.
4. **Text area** with character counter and the cap.
5. **Play / stop / download.**
6. **Progress states:** "Downloading model (n of m MB)", "Preparing", "Generating", with cancel at every stage.

### 6.2 First-use cost, handled honestly

- Show the download size **before** the download starts and ask for an explicit click on large models (over about 100 MB). Warn on mobile data using `navigator.connection` where available.
- Cache downloads and show "Cached. Ready offline" afterwards. Offer a "Clear downloaded models" control with sizes.
- Handle storage quota errors with a clear message, not a silent failure.

### 6.3 Device honesty

- Never promise real-time. After the first synthesis show measured speed ("generated 12 s of audio in 4 s").
- On weak devices, steer to the smallest models.
- Accessibility: keyboard-complete, screen-reader labels, visible focus, respects reduced motion. Run axe in CI.

### 6.4 Responsible use

- Voice cloning (Pocket TTS and others) can impersonate people. Do not ship cloning in v1. Note that the main competitor (offlinetts.com) does offer cloning: refusing it is a deliberate trust position we can state, not a gap we apologise for. If added later: require an explicit consent statement, add a visible notice, and follow each model's "Prohibited use" terms.
- OpenRAIL-M (Supertonic) bars impersonation and undisclosed synthetic content [Search]. The UI should say generated audio is synthetic where a license requires it.

---

## 7. Phases, with acceptance criteria

**Revised 2026-12-10: one launch.** The phases below are the **build order**, not release dates. Nothing ships until the full site in `SITE-PLAN.md` §2 is ready (launch checklist in `SITE-PLAN.md` §5). **The ordered, executable version of this section is `docs/BUILD.md`; follow that, not the durations below.**

### Phase 0: Foundations (about 3–5 days)

Deliverables:
- Astro repo scaffold (TypeScript strict, React integration), GPL-3.0 `LICENSE`, `README`, CI (`astro check`, lint, unit tests, build).
- Spike inside the scaffold: a module worker plus an `onnxruntime-web` WASM file bundled by Astro's build and served from the deployed Worker, confirming single-threaded WASM runs with no COOP/COEP headers (5.5).
- **sherpa-onnx runtime-loading spike (half a day to a day).** Build the sherpa-onnx WASM TTS module **without** a preloaded model, write a Piper voice into its virtual file system at runtime and synthesize. If that works, Phases 3–4 shrink: one adapter covers Piper, Matcha, Kitten and possibly Pocket. Record the result in `docs/spikes/sherpa-onnx.md`.
- Registry-driven static pages: `getStaticPaths()` emits a model page per registry entry (with the fake engine as the first entry).
- Registry schema and `check-registry.ts`.
- `Adapter` interface, `engine-client`, `device`, `selfcheck`, `chunker`, playback, WAV export.
- A fake "sine-wave" engine used for tests, so the app shell is testable without any model.

Accept when: the shell plays a test tone through the full path (picker → worker → chunk stream → audio → download) and CI is green.

### Phase 1: First real engine (about 1 week)

Supertonic 3 is the proof: it is ONNX, it has an official `web/` example (WebGPU/WASM), and it covers 31 languages in one model [Verified: archived repo and model card]. The upstream archive is acceptable for this role because the weights are frozen and we self-host them, but it means **no upstream fixes**: any bug in the web example is ours.

- Spike (see 9.1): confirm the web build runs, real size, speed on CPU and GPU, audio quality, license text (OpenRAIL-M) read in full, and the list of preset voices.
- Fallback if the spike fails: Phonon 31m (Apache-2.0, WebGPU/WASM, English only) takes the Phase 1 slot.
- Implement the adapter with load progress, self-check, cancellation.
- Self-host and pin the weights (section 8).

Accept when: a visitor on desktop Chrome hears speech within one click after the download, and cancel works at every stage. A failure of the GPU self-check demonstrably falls back to CPU (test by forcing a bad result).

### Phase 2: Kokoro (about 1 week)

- Re-implement the Kokoro engine against the generic interface, **with our own code** (see 3.4 on reusing audiobook-tools code).
- With GPL accepted, evaluate using `kokoro-js` directly versus our own port of the audiobook-tools approach. Pick one and record why.
- Add Kokoro v1.0 languages one at a time. For each: phonemizer, 5 test sentences, native-speaker or at least careful listen test. Kokoro has 3 or fewer voices for Spanish, Portuguese, Italian and French (French has one B- voice) [Verified: `VOICES.md`]. Those languages are better served by Supertonic 3 or KittenTTS 2. Do not spend effort polishing them in Kokoro.

Accept when: English voices match the quality of audiobook-tools' Kokoro, and every non-English Kokoro voice we list has had a listen test.

### Phase 3: KittenTTS, Phonon and Pocket TTS (about 1–2 weeks)

- **KittenTTS 2** (pico, nano, mini; Apache-2.0): first prove that its "bundled G2P" runs in a browser. If it does, KittenTTS 2 mini (16 languages, 118 voices) becomes a major multilingual engine. If it does not, ship **KittenTTS 0.8** (English) through `@kittentts/web` or sherpa-onnx, and revisit KittenTTS 2 later.
- **Phonon 31m** (Apache-2.0, English): adapter through its official JS/WASM package if its license and size check out, or through ORT Web directly.
- **Pocket TTS**: resolve the gate question first. CC-BY-4.0 weights permit redistribution with attribution, but the HF gate's prohibited-use conditions are a separate agreement: record in the spike whether mirroring is acceptable and how we pass those conditions on to visitors. **Offer only the CC0 and CC-BY voices** (`voice-donations`, `voice-zero`, `vctk`, `alba-mackenna`, `cml-tts/fr`); never `expresso` or `ears`. Pocket is CPU-only in the current ports, so ship it only if it is usable at the thread count we actually get (5.5). Otherwise label it "experimental: slow on most devices".

Accept when: each model passes the self-check on at least three different machines and the license/attribution panel is correct.

### Phase 4: Piper voices and sherpa-onnx (about 2 weeks)

- Build on the Phase 0 sherpa-onnx spike. Model types are confirmed in source (4.2); what remains is runtime model loading, bundle size and CPU speed. Its default text frontend is a `piper-phonemize` WASM bundle (eSpeak-based, GPL), which is acceptable under our license.
- Choose the Piper runtime (sherpa-onnx versus an MIT port such as `vits-web` or `piper-plus`) after the spike. Prefer whichever also runs Matcha and Kitten, so that one runtime is maintained, not three.
- Ingest the voice list with **per-voice license data**; auto-hide non-commercial voices. This is the highest-risk data-entry step: automate it and review it by hand.

Accept when: at least 50 voices across at least 10 languages work, every one has license metadata, and none flagged non-commercial appears in the production build.

### Phase 5: Hardening and launch (about 1–2 weeks)

- Real-device testing matrix (section 9).
- Performance and memory budgets (9.3).
- SEO, content pages, `NOTICE`/licenses page, privacy page.
- Ads (only after the product is stable; see 13).
- Legal review of the license mix.

### Phase 6: Later

Web Speech fallback (can come earlier; it is trivial), Chatterbox Turbo as opt-in (official ONNX exists), Matcha for Chinese via sherpa-onnx, tests of Soprano, Ming tiny, MOSS-TTS-Nano and MeloTTS, then an optional hosted API (section 14).

---

## 8. Hosting and delivery

### 8.1 The constraint

Cloudflare Workers static assets cap **one file at 25 MiB** on both free and paid plans, with at most 20,000 files per Worker version on free and 100,000 on paid (the higher count needs Wrangler 4.34.0+) [Verified: Workers limits page, 2026-12-10]. Most model files exceed the size cap, and the per-voice sample files count against the file limit. The site code, small JSON and samples are served from the Worker/Pages build; **weights live elsewhere**.

### 8.2 Plan

- **Primary:** Cloudflare R2 behind a custom subdomain, public bucket, CORS set for our origin . [Verified: R2 pricing page, 2026-12-10]:
  - Free each month: 10 GB-month of Standard storage, 1 million Class A (write) and 10 million Class B (read) operations. **Egress is free.**
  - Paid: Standard storage $0.015 per GB-month, **rising to $0.0185** for new pay-as-you-go subscriptions from 2027-01-01 (existing ones keep $0.015 until 2027-03-15). Class A $4.50 and Class B $0.36 per million.
  - Every weight download is one Class B operation (a few, if files are chunked), so 10 million free reads a month covers a lot of visitors. Put Cloudflare's cache in front of the custom domain so repeat downloads do not reach R2 at all.
- **Fallback origin:** Hugging Face at a pinned commit (what audiobook-tools does today [Verified]). Free, but with no uptime guarantee, and gated repos (Pocket TTS) cannot be hot-linked. Archived upstreams (Supertonic) make self-hosting a necessity, not a choice.
- **Files over any limit:** split into chunks and reassemble in the worker, or use range requests.
- **Integrity:** the registry stores `sha256` per file. The worker verifies after download and refuses to load on mismatch.
- **Immutability:** weights are published to content-addressed or versioned paths and never overwritten.
- **Caching headers:** long-lived `immutable` for weights; short for the registry.
- **Dependencies:** pin ONNX Runtime and any WASM at exact versions and host them ourselves rather than relying on a public CDN, so nothing can change under the live site. (audiobook-tools loads ORT from jsDelivr at an exact version [Verified]; self-hosting is stricter.)

### 8.3 Budget to calculate before launch

Total weight storage ≈ sum of all variants offered. Estimate from published sizes, **to be replaced with measured values**:

| Item | Estimate |
|---|---|
| Kokoro q8 + fp32 | about 0.4 GB |
| Supertonic 3 (one or two precisions) | about 0.2–0.4 GB [Unverified: file sizes not on the card] |
| KittenTTS 2 (pico + nano for 8 languages, mini int8) | about 0.3 GB |
| KittenTTS 0.8 (all three) | about 0.2 GB |
| Phonon 31m | about 0.07 GB |
| Pocket TTS (int8 + fp32) | about 0.5 GB |
| Piper, curated 50 voices at about 60 MB | about 3 GB |
| **Total** | **about 5 GB** |

That fits inside R2's 10 GB free tier. Even 50 GB would cost under $1 a month at the 2027 rate. **Storage cost is not a real constraint**; the real limits are the curation and listen-testing work, and the visitor's download size. Curate Piper for quality reasons, not storage reasons.

---

## 9. Testing and verification

### 9.1 Per-model "spike checklist" (do this before building any adapter)

For each candidate, record the answers in `docs/spikes/<model>.md`:

**Licensing**
- [ ] Code license read from the repository's own LICENSE file.
- [ ] Weights license read from the model card **and** the LICENSE file.
- [ ] Every voice's license (if separate).
- [ ] Commercial use allowed? Ads allowed? Attribution text required?
- [ ] Use restrictions (OpenRAIL-M style)? List them.
- [ ] May we redistribute the weights from our own storage? (Gated repos: read the terms.)
- [ ] Compatible with GPL-3.0 for the code we ship? (Ask counsel if unsure.)

**Technical**
- [ ] Runs in a browser at all: runtime (ORT Web, Transformers.js, WASM build, other).
- [ ] WebGPU works; WASM works; which precision per device.
- [ ] Real download size of each variant; peak memory during load and during synthesis.
- [ ] Time to first audio and real-time factor on: low-end laptop CPU, mid laptop with integrated GPU, a mid-range Android phone, an iPhone.
- [ ] Single-threaded WASM only (no COOP/COEP): is it still usable?
- [ ] Phonemizer needed? Which one? License of that phonemizer?
- [ ] Max input length per call; behavior past it.
- [ ] Sample rate, channels, output range (clipping?).
- [ ] Deterministic or sampled output? (Affects tests.)

**Quality**
- [ ] 20-sentence listen test: names, numbers, dates, abbreviations, questions, long sentences.
- [ ] Stability: any hallucination, repeats, skipped words, noise?
- [ ] Languages tested and by whom.

**Operational**
- [ ] Is the project maintained? Last release; announced discontinuation? (Supertonic: mirrors claim wind-down, unconfirmed [Search].)
- [ ] Any telemetry or network calls the runtime makes on its own? (Privacy promise.)
- [ ] Any watermarking in the output? (Chatterbox [Search].)

**Decision:** ship / ship experimental / hold / reject, with the date and the evidence.

### 9.2 Automated tests

- **Unit:** registry schema, license rules, chunker, WAV/MP3 writers, self-check scoring (feed it noise, silence, NaN, clipped, truncated, and real speech).
- **Adapter contract tests:** one shared suite every adapter must pass (load, progress monotonic, speak streams ordered chunks, cancel stops within one chunk, dispose frees memory).
- **E2E (Playwright):** the pre-installed Chromium is available in cloud containers. Cover the main flow with the fake engine for speed, plus a small nightly job that downloads and runs real models.
- **Audio round-trip check:** transcribe generated audio with an open speech-to-text model and compare to the input text (audiobook-tools used a Whisper round-trip for its samples [Verified: STATUS notes]). Use it as a regression signal, not as proof of quality.
- **Accessibility:** axe on every page and state.

### 9.3 Real-device matrix and budgets

Matrix (minimum): Chrome and Edge (Windows, with and without discrete GPU), Chrome on macOS, Safari on macOS and iOS, Firefox desktop, Chrome on a mid-range Android.

WebGPU status to test against [Search: web.dev and TechSpot, late-2025 sources; re-check the WebGPU implementation-status page before testing]: Chrome/Edge yes; **Safari 26 yes, including iOS 26 and iPadOS 26** (so iPhones now take the WebGPU path and need the self-check as much as desktops do); Firefox 141+ on Windows and 145+ on Apple-silicon macOS; Firefox on Linux, Android and Intel Macs is still in progress, so those fall back to WASM.

All CPU measurements are single-threaded (5.5). Compare our numbers with `ngelik/tts-bench` where the models overlap, as a sanity check.

Budgets to set after the first spike, then enforce in CI where possible:
- JavaScript shipped before any model loads: small and fixed (decide a number, e.g. under 300 KB gzipped).
- Peak memory per model and a refusal threshold below which we do not offer the model.
- Real-time-factor threshold below which the UI shows a slow-device warning.

### 9.4 Privacy verification

- Network audit: after the model is cached, synthesizing text must produce **zero** network requests carrying user text. Add a Playwright assertion for this on every engine.
- No analytics that capture input text. If analytics are added, review them against this rule.

---

## 10. Security and robustness

- **Supply chain:** pin every dependency and model file by hash; review model repos for unexpected code (some ship custom loaders).
- **CSP:** strict content-security-policy; allow only our own origins and the ad provider once ads exist.
- **Worker isolation:** each engine in its own worker so a crash does not take down the page.
- **Memory and failure handling:** out-of-memory and quota errors must surface as readable messages with a "try a smaller model" action, not a blank page.
- **Abuse:** there is no server to abuse, which is the point. A future API would need rate limiting and abuse controls (section 14).
- **Third-party scripts (ads), revised 2026-12-10:** ads now run on the tool page too (5.5). An ad network's loader script runs in our page and **can technically read the text box**, even though reputable networks do not. So:
  - Word the privacy promise exactly: "Your text is processed on your device and never uploaded **by us**", and state on `/privacy/` that the page shows third-party ads and which network.
  - Choose an ad network with a published policy against reading page content beyond the URL, and use the strictest settings (non-personalised ads where offered, especially for the EU).
  - Keep ad slots outside the tool component; reserve their size to avoid layout shift.
  - Re-run the privacy check (9.4) with ads enabled: no request may carry the typed text.
  - Consider offering the tool on a no-ads page for sensitive text later (the "fast mode" idea in 5.5 would also give this).

---

## 11. SEO and content plan

**Superseded by [`SITE-PLAN.md`](SITE-PLAN.md) and [`docs/SEO.md`](docs/SEO.md) (2026-12-10)**, which has the full site map, page types, the research programme that produces all content, the launch sequence and the keyword data (DataForSEO, US plus Germany, Brazil, Spain, France and India).

Summary of the strategy:

- **No blog.** Every page is a tool or a page of our own measurements (speed, accuracy, tricky-text handling, listener preference, license audit, voice measurements), generated from versioned datasets that we publish as open data.
- **Where traffic will come from first:** localized tool pages in German, Spanish, Portuguese and French (native searches with difficulty 2–22), per-voice and per-model pages ("kokoro voices" +805% yoy), task tools with weak competition (robot voice generator 6,600/month at difficulty 1; read aloud pdf 3,600 at 13; pronunciation generator 2,900 at 24), and a measured leaderboard ("tts leaderboard", "best open source tts", "local tts", all growing).
- **Head terms** ("text to speech", "free tts") are long-term targets for the homepage tool only.

---

## 12. Naming and domain

**Decided 2026-12-10 by the owner: OpenTTS at `opentts.app`.** The owner chose to keep the name after reading the risks below. RDAP still showed `opentts.app` unregistered on 2026-12-10: register it now.

How we reduce the risk of the `opentts.ai` overlap:
- Register `opentts.app` immediately (and `opentts.dev` as a redirect if cheap).
- Brand visibly as an **open-source** project: the header and titles use "OpenTTS" with the tagline "open-source voices in your browser"; the About page states we are not affiliated with opentts.ai, and credits the archived open-source OpenTTS project.
- Never use their logo, colours or wording; never bid on or target their brand searches.
- Run a trademark search (USPTO, EUIPO) before launch; if a registered "OpenTTS" mark exists in our class, the owner decides again before launch. Because the name lives only in `src/site.config.ts`, a rename later is a config change plus a domain redirect.

Background (the risks the owner accepted):

The original reasons still hold: "open" is the differentiator, the name avoids the existing **FreeTTS** brand, and it keeps "free" out of a name that may later sell an API. But the research pass found:

- **`opentts.ai` is a live TTS product branded "OpenTTS"** ("© 2026 Open TTS"; Web Speech free, OpenAI TTS premium, API and cloning "coming soon") [Verified: home page]. It was registered 2025-03-21 [Verified: RDAP]. Owning `opentts.app` would put us next to a commercial same-name product in the same category. That means confused users, split brand searches and a real chance of a trademark dispute in which they have the earlier use.
- `opentts.org` has been registered since 2014 [Verified: RDAP]; its content could not be checked from this environment.
- `synesthesiam/opentts` (MIT, archived 2025-10-06) and the older `razr/opentts` accessibility project also use the name [Search].
- `opentts.app`, `opentts.dev` and `opentts.io` returned "not found" from RDAP on 2026-12-10, so they appear unregistered [Verified: RDAP; confirm at a registrar].

To check before buying or launching:

- [ ] Domain availability, history, and any blacklisting. (RDAP snapshot 2026-12-10: `.app`, `.dev`, `.io` free; `.org`, `.ai` taken.)
- [ ] Trademark search for "OpenTTS" and "FreeTTS" in the relevant jurisdictions.
- [ ] The existing **OpenTTS** software project (MIT Docker server by synesthesiam, archived 2025-10-06 [Search]), the **opentts.ai** product [Verified], and the **Open TTS Tracker**: confirm no confusion or conflict, and consider mentioning the open-source ones respectfully in the About page.
- [ ] Whether `freetts.dev` is related to the FreeTTS product. I could not confirm either way [Search]. Do not use it as a primary domain.
- [ ] Social handles and the package/repo names.

---

## 13. Monetization

The user-stated plan: display ads first; a free-or-paid API later.

- **Ads:** allowed under GPL. Keep ad scripts away from the text-input surface, keep page speed and accessibility intact, and do not let ad revenue drive adding models with unclear licenses. Respect each model's terms: **none of the offered weights or voices may be non-commercial.**
- **Sponsorship and donations** are an alternative with no ad-script risk.
- **Affiliate links** only where clearly labelled and relevant.

---

## 14. Possible later: a hosted API (out of scope now)

Because the product's promise is "free for me and for users", an API is where real costs return (GPU/CPU time, bandwidth, abuse). If pursued:

- Plain GPL does not require releasing server code, but check each dependency for AGPL.
- A client SDK that bundles GPL code would need its source released.
- Rate limits, authentication, abuse monitoring, and a clear cost model are required before launch.
- Keep it a separate service so the free browser product stays unaffected.
- Decide pricing only after measuring real compute cost per character.

---

## 15. Risks and mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| A model's license turns out to forbid ads or redistribution | Legal exposure, forced takedown | Spike checklist (9.1) before any adapter; per-voice license data enforced by CI; legal review before launch |
| Upstream project disappears (**Supertonic confirmed archived 2026-09-09** [Verified]; synesthesiam OpenTTS and MIT Piper also archived) | Weights vanish; no bug or security fixes | Self-host pinned copies where license allows; keep the hash; treat archived engines' web code as ours to maintain; keep a second engine for each major language so no language depends on one archived model |
| Single-threaded WASM too slow on many devices (confirmed "several times slower" for Pocket [Search]) | Poor experience, high bounce | Prefer models that are fast single-threaded; WebGPU path; show measured speed; honest warnings; isolated fast mode kept as a later option (5.5) |
| WebGPU produces garbage on some drivers | Users hear noise | Self-check on every WebGPU load; remembered fallback |
| Large downloads on mobile data | Anger, quota failures | Show size first, require click, detect cellular, handle quota errors |
| Storage costs exceed free tier | Small bills (downgraded: about 5 GB estimated vs 10 GB free; 50 GB is under $1 a month [Verified pricing]) | Budget table (8.3); set R2 usage alerts |
| GPL/OpenRAIL-M interplay misjudged | Compliance problem | Counsel review; keep a LICENSES doc generated from the registry |
| Name conflicts (**live `opentts.ai` product**, FreeTTS, archived OpenTTS projects) | Confusion, split brand searches, trademark claim with them as earlier user | Choose a distinct name before buying a domain (12) |
| A competitor already offers the same concept (offlinetts.com) | Harder SEO, "why you?" problem | Differentiate on GPL source, per-voice license transparency, measured benchmarks (1.5); do not chase feature parity (no cloning) |
| One family mixes permissive and non-commercial members (Phonon, Pocket voices, KittenTTS 2) | A non-commercial variant slips in by family name | Registry license is per variant and per voice; CI rejects any entry without its own license URL |
| Voice-cloning misuse | Reputational and legal | No cloning in v1; consent flow and terms if added later |
| Maintenance load grows with every engine | Project stalls | Hard cap on engines at launch (6 neural + eSpeak NG); shared adapter contract tests; mark engines `experimental` until stable |
| Quality varies and brand suffers | Weak first impression | Curate: label each model's strengths honestly; do not list weak models just to inflate counts |

---

## 16. Open questions (need an owner's decision)

1. Final license: GPL-3.0 as planned? Any contributor agreement?
2. ~~Final name and domain.~~ **Decided 2026-12-10: OpenTTS, `opentts.app`** (section 12).
3. ~~Vite or Astro for the app shell?~~ **Decided: Astro** (React island for the playground; see 5.1). Still open: React versus Preact for the island. Recommendation: React, which matches audiobook-tools and the existing islands knowledge. Switch to Preact only if the 9.3 JavaScript budget is missed.
4. Hosting split: R2 primary and HF fallback, or R2 only? Recommendation: R2 only for production (archived and gated upstreams make HF unreliable), with HF links kept in the registry as provenance.
5. Piper scope: full catalogue or curated subset? Storage is no longer the reason to limit it (8.3); quality and license review are. Recommendation: a curated 30–50 voices with commercial-use licenses confirmed, grown over time.
6. Languages at launch beyond English. With Supertonic 3 (31 languages) and possibly KittenTTS 2 (8–16), **coverage is cheap; listen-testing is the bottleneck.** Which languages can you or your contacts listen-test? Recommendation: launch with English plus the languages that both Supertonic 3 and a second engine cover (Spanish, French, German, Italian, Portuguese), and mark the rest "untested" until reviewed.
7. Text length cap for v1. Recommendation: 10,000 characters as planned.
8. Is voice cloning explicitly out for v1? Recommendation: yes, and say so as a trust position (6.4).
9. Analytics: none, or privacy-respecting and text-free?
10. When to enable ads relative to launch?
11. ~~Cross-origin isolation for multi-threaded WASM?~~ **Decided 2026-12-10: no.** Ads stay on every page; single-threaded WASM; fast mode set aside (5.5).
13. ~~Small backend?~~ **Decided 2026-12-10: build it from the start** (5.7).
12. ~~Pocket TTS gate.~~ **Decided 2026-12-10 (owner: "if it is safe, do it"): include, with safeguards.** Checked 2026-12-10: the weights are tagged CC-BY-4.0 (redistribution allowed with attribution); the visible gate conditions forbid voice impersonation/cloning without consent, presenting output as real recordings, fraud, misinformation and harmful use; no commercial-use ban was visible; the full gate text is behind a Hugging Face login and was not read. Safeguards, all required in step 10g of `docs/BUILD.md`:
    - The owner logs in to Hugging Face once, accepts the gate, and pastes the full conditions text into `docs/spikes/pocket-tts.md`. **If that text forbids re-hosting or commercial use, Pocket is dropped** (its model page is removed, 27 pages).
    - Ship only the CC0 and CC-BY-4.0 voices (`voice-donations`, `voice-zero`, `vctk`, `alba-mackenna`, `cml-tts/fr`, and `estelle` only if its source clip is confirmed CC0). Never `expresso` ("cosette"), `ears` ("jean"), the CC-NC clip in `unmute-prod-website`, or voices with no stated license ("giovanni", "lola", "juergen", "rafael" on an undocumented branch).
    - No voice cloning (already our rule, 6.4). Show CC-BY attribution on the model page and in `NOTICE.md`; our terms page repeats the prohibited uses.
    - CPU-only and slow single-threaded: label it honestly from the speed lab.

---

## 17. First five concrete tasks

0. **Register `opentts.app`** (name decided, 16.2) and reserve matching social handles.
1. Create the Astro scaffold (TypeScript strict, React island, GPL-3.0 `LICENSE`, README with the privacy promise, CI). Prove that a module worker with a WASM asset builds and runs without cross-origin isolation (5.5).
2. Write `registry/schema.json` and `scripts/check-registry.ts`, with failing tests for missing license data **per variant and per voice**.
3. Implement `Adapter`, `engine-client`, `device`, `selfcheck`, `chunker`, playback and WAV export, with the fake engine.
4. Run two spikes and write them up in `docs/spikes/`: **Supertonic 3** (9.1) and **sherpa-onnx runtime model loading** (Phase 0). The second decides how many adapters Phases 3–4 need.
5. Implement the Supertonic 3 adapter end to end, behind the registry.

After these, the architecture is proven and every later model is an incremental addition.

---

## Appendix A: Source notes

- audiobook-tools files read: `CLAUDE.md`, `src/workers/kokoro.worker.ts`, `src/engine/kokoro-client.ts`, `src/engine/voices.ts` (first 60 lines), `wrangler.jsonc`, and parts of `docs/STATUS.md`.
- Model facts come from: the Supertonic and Pocket TTS Hugging Face model cards (read directly), search results for KittenTTS, Soprano, Chatterbox, Piper, Kokoro languages, and a third-party license roundup (cekura.ai, which is an aggregator: treat its license statements as pointers, not authority).
- **Read directly in the 2026-12-10 research pass:**
  - Models: `supertone-oss-archive/supertonic` (archive notice), `Supertone/supertonic-3` model card, `KittenML/KittenTTS` README, the model cards of `KittenML/kitten-tts-2`, `-2-mini`, `-2-nano` and `-2-pico`, `KittenML/KittenTTS-web`, `hexgrad/Kokoro-82M` `VOICES.md`, `kyutai/pocket-tts` model card, `kyutai/tts-voices` (per-folder licenses), `ahk-d/pocket-tts-fast` README, and Gradium's Phonon release post.
  - sherpa-onnx source: `wasm/tts/assets/README.md`, `wasm/tts/CMakeLists.txt` and `sherpa-onnx-wasm-main-tts.cc`.
  - Cloudflare: the Workers limits page and the R2 pricing page.
  - Competitors and naming: the offlinetts.com voice library and landscape blog, the opentts.ai home page, and RDAP records for the opentts.* domains.
- Search snippets only (re-check): Piper browser port licenses, Piper per-voice licenses, Chatterbox status and ONNX release, ONNX Runtime Web threading defaults, LAME/MP3 encoder licenses, WebGPU browser status, synesthesiam OpenTTS archive date, the Chrome built-in TTS engine article (mer.vin).
- Cloudflare limits: originally from Cloudflare's Pages documentation via a search result; now confirmed on the Workers limits page.
- Search volumes from DataForSEO's Google Ads search-volume endpoint (US, English); they are estimates, and DataForSEO SERP endpoints timed out so no live ranking data was obtained.

## Appendix B: What I did not verify

- The contents of `g2p.ts`, `voice-check.ts`, the narrator code, and how `kokoro-js` compares to the custom Kokoro code.
- ~~Which sherpa-onnx models actually run in WASM.~~ Resolved from source (4.2). Runtime loading is verified (`docs/spikes/sherpa-onnx.md`, 2026-12-11). Still unverified: WebGPU in that build and its LICENSE file at our pinned tag.
- Whether any Piper browser port's license is compatible with GPL-3.0. Partly resolved: the main ports state MIT, which is GPL-compatible [Search]; read each LICENSE file before use.
- ~~Exact R2 free-tier limits and current pricing.~~ Resolved (8.2).
- ~~Pocket TTS's full voice license list.~~ Resolved (4.1). Gate decision: 16.12 (include with safeguards; full gate text still to be read by the owner).
- Whether KittenTTS 2's bundled G2P runs in a browser.
- Supertonic 3's exact file sizes and preset voice count.
- Phonon's npm package license, and its real speed on our device matrix (vendor numbers only so far).
- Each Piper voice's license (needs the automated ingest in Phase 4).
- Soprano, Ming, MOSS-TTS-Nano and MeloTTS in a browser.
- Trademark status of "OpenTTS" and "FreeTTS" in USPTO/EUIPO. Domain status is known from RDAP; who runs `opentts.ai` and `opentts.org` is not.
- Whether Cloudflare Workers static assets support per-path COOP/COEP headers through `_headers`.
- How deep offlinetts.com's license disclosure goes (its "Sources and rights" section was not captured).
- Live Google rankings for any keyword.
