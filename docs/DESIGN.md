# Design and interaction spec

**Read with:** `CLAUDE.md` (rules), `SITE-PLAN.md` (pages and content), `docs/SEO.md`, `docs/ADS.md`, `docs/BUILD.md` (step-by-step build).
**Goal:** a site that makes people say "wow" the first time they press Play, and still loads fast, ranks in search, works without a GPU, and leaves room for ads without irritating anyone.

Brand: **OpenTTS** (`opentts.app`). Everywhere in code it comes from `src/site.config.ts` (`SITE_NAME`, `DOMAIN`). In this document it is written **{Brand}**.

---

## 1. Concept: "the voice you can see"

Speech is invisible. The site makes it visible. A single living object, the **Voice Field**, sits at the centre of the experience: a cloud of light particles that rests quietly, gathers itself while a model downloads, and moves with the sound when a voice speaks. Every voice has its own colour signature, so voices feel like characters, not dropdown entries.

Everything else is calm, precise and data-rich, like a well-made audio studio: dark surfaces, crisp type, exact numbers, soft glows only where sound happens. **One spectacular thing, everything else quiet.** That is how it stays impressive without becoming tiring or slow.

### Design principles

1. **Sound drives motion.** Big motion only happens because audio is playing, loading, or the user touched something. Nothing animates for decoration on its own beyond a slow idle "breathing".
2. **Text is always real HTML.** Canvas and WebGL are decoration on top. Every word, number and table that matters for SEO or accessibility is in the DOM.
3. **First paint is instant.** The 3D scene never blocks the page. A static poster of the Voice Field paints first; WebGL fades in after the page is interactive.
4. **Honest data, beautifully shown.** Charts and tables are where the site shows off its research. They animate in once, then stay still.
5. **Degrade gracefully.** No WebGL, low memory, data-saver or `prefers-reduced-motion` → the same layout with a static or 2D version. Nothing breaks, nothing is missing.
6. **Ads are part of the grid from day one** (as "house panels" until ads are switched on), so turning ads on never shifts the layout. See `docs/ADS.md`.

---

## 2. Technology choices (decided)

| Need | Choice | License | Why |
|---|---|---|---|
| Site framework | Astro (static output) + React islands | MIT | Decided in `PLAN.md` §5.1 |
| Styling | Tailwind CSS v4 + CSS custom properties (design tokens) | MIT | Fast to build, tokens keep themes consistent |
| UI animation | `motion` (the Motion library, formerly Framer Motion) | MIT | Springs, layout animations, gestures in React |
| Page transitions | Native View Transitions via Astro's `<ClientRouter />` | MIT | Morph the Voice Field and headers between pages without a single-page app |
| 3D | Three.js (plain module, **not** react-three-fiber) | MIT | Smaller bundle and full control; one shared scene class |
| 2D charts | Hand-written SVG components + `d3-scale`/`d3-shape` only | ISC | Small, server-renderable charts (SEO and no layout shift) |
| Icons | Lucide (`lucide-react`, tree-shaken) | ISC | Consistent line icons |
| Fonts (self-hosted, variable) | **Geist** (UI), **Geist Mono** (numbers, code), **Instrument Serif** (large display headings) | SIL OFL 1.1 | Distinctive, readable; verify each license file when adding |
| Audio analysis | Web Audio API `AnalyserNode` | Browser | Drives all audio-reactive visuals |

Rules: no jQuery, no GSAP (its license changed hands; avoid the question), no Lottie files, no autoplaying video. Check every new dependency's license against GPL-3.0 before adding (`PLAN.md` §3).

---

## 3. Visual system

### 3.1 Themes

Dark is the default ("studio"); light ("paper") is a full theme, not an afterthought. Theme follows `prefers-color-scheme` (browsers with no setting report light, so those visitors get light), with a toggle saved in `localStorage`. Dark is what shows when JavaScript is off. Both themes must pass WCAG 2.2 AA contrast.

### 3.2 Colour tokens (CSS custom properties)

```css
/* src/styles/tokens.css */
:root[data-theme="dark"] {
  --bg:            #0A0C10;  /* page */
  --bg-raised:     #12151C;  /* cards, tool surface */
  --bg-sunken:     #07080B;  /* inputs, wells */
  --line:          #232733;  /* hairlines */
  --text:          #ECEEF3;
  --text-muted:    #9AA1B2;
  --text-faint:    #646B7D;
  --accent:        #7C8CFF;  /* interactive (links, focus, primary button) */
  --accent-ink:    #0A0C10;  /* text on accent */
  --good:          #3DD68C;  --warn: #F5B547;  --bad: #FF6B6B;
  --glow:          0 0 40px rgb(124 140 255 / 0.35);
}
:root[data-theme="light"] {
  --bg: #F7F6F2; --bg-raised: #FFFFFF; --bg-sunken: #EFEDE7; --line: #E2DFD6;
  --text: #15171C; --text-muted: #555B68; --text-faint: #858B97;
  --accent: #4352E8; --accent-ink: #FFFFFF;
  --good: #127A4A; --warn: #916018; --bad: #BE3D3D; /* darkened from the first draft to pass AA 4.5:1 as text on all light surfaces */
  --glow: 0 0 32px rgb(67 82 232 / 0.18);
}
```

### 3.3 Voice signature colours

Each **model** has a hue; each **voice** gets a shade within it, derived deterministically from its id (hash → lightness and chroma offsets in OKLCH), so the same voice always has the same colour everywhere: Voice Field, voice chips, charts, leaderboard.

| Model | Base hue (OKLCH h) |
|---|---|
| Kokoro | 285 (violet) |
| Supertonic | 200 (cyan) |
| KittenTTS | 30 (amber) |
| Phonon | 150 (green) |
| Piper | 250 (blue) |
| Pocket TTS | 340 (rose) |
| eSpeak NG (robot) | 95 (acid yellow-green) |

Function: `voiceColor(modelId, voiceId, theme) → { core, glow }` in `src/design/voiceColor.ts`, unit-tested for contrast against `--bg-raised` in both themes.

### 3.4 Typography

| Role | Font | Size (desktop / mobile) | Notes |
|---|---|---|---|
| Display (H1 on home and hubs) | Instrument Serif, italic for one emphasised word | 72 / 44 px, line-height 1.0 | e.g. "Text to speech you can *see*" |
| H1 (other pages) | Geist 600 | 48 / 34 px | |
| H2 | Geist 600 | 30 / 24 px | |
| H3 | Geist 600 | 20 / 18 px | |
| Body | Geist 400 | 17 / 16 px, line-height 1.6 | |
| Data, numbers, timings | Geist Mono, tabular figures | 15 px | All measured numbers are mono so they line up |
| Small/labels | Geist 500 | 13 px, letter-spacing 0.02em | |

Fonts: self-hosted WOFF2, `font-display: swap`, preload only Geist 400 and 600 (Latin subset). Devanagari, Japanese and Chinese pages fall back to system fonts (`Noto Sans` stack); no large CJK webfonts.

### 3.5 Space, shape, depth

- Spacing scale (px): 4, 8, 12, 16, 24, 32, 48, 64, 96, 128.
- Radius: 10 (controls), 16 (cards), 28 (the tool surface), full (pills, play button).
- Depth: no heavy drop shadows. Surfaces are separated by `--line` hairlines and one level of `--bg-raised`. Only sound-related elements glow.
- Grain: a 2% noise texture (tiny PNG, tiled) over `--bg` in dark mode for a premium, non-flat feel.

### 3.6 Layout grid

- Max content width 1280 px; 12 columns, 24 px gutters on desktop; 4 columns, 16 px gutters on mobile.
- Two layout types:
  - **Tool layout** (home, localized, language pages, tools): tool surface spans columns 1–8 on desktop with a 300 px **right rail** (columns 9–12) that holds context panels and, later, the sticky ad. On mobile the rail content moves below the tool.
  - **Data layout** (model pages, leaderboard, voices, licenses, methodology): reading column of max 760 px for prose, full-width (up to 1280 px) for tables and charts, with the same 300 px right rail from 1280 px wide.
- The rail and in-content "slot zones" are defined in `docs/ADS.md` and exist from the first build.

---

## 4. Motion system

### 4.1 Tokens

```ts
// src/design/motion.ts
export const ease = {
  out:    [0.16, 1, 0.3, 1],     // entrances
  inOut:  [0.65, 0, 0.35, 1],    // morphs
};
export const dur = { micro: 0.12, short: 0.24, medium: 0.48, long: 0.9 };
export const spring = { snappy: { type: 'spring', stiffness: 520, damping: 34 },
                        soft:   { type: 'spring', stiffness: 180, damping: 24 } };
```

### 4.2 Rules

- Entrances: fade + 12 px rise, `dur.medium`, staggered 40 ms, **once** per element (IntersectionObserver), never on scroll back.
- Hover: 120 ms colour/scale ≤ 1.02. Buttons press to 0.97 on pointer down.
- Numbers that change (timers, counters, leaderboard values) roll with tabular digits.
- No parallax on text. No scroll-jacking. No animation longer than 900 ms except audio-driven ones.
- `prefers-reduced-motion: reduce` → disable entrances, transitions and the 3D scene's motion; keep instant state changes and the static poster.

---

## 5. The Voice Field (shared 3D component)

The single "wow" engine, reused across pages with presets.

### 5.1 What it looks like

- About 18,000 points (desktop) / 8,000 (mobile) arranged on a soft sphere with curl-noise drift: a glowing, breathing cloud in the voice's colour.
- **Idle:** slow breathing (scale ±2% over 6 s), gentle drift, subtle response to the pointer (the cloud leans 3–5° toward the cursor).
- **Typing:** every keystroke sends a faint ripple across the surface (rate-limited to 10/s).
- **Loading a model:** the cloud starts scattered (radius ×2.5, low opacity) and **assembles as the download progresses**: progress 0→1 maps to cohesion. At 100% it snaps into shape with a soft flash. The wait becomes a show, and the progress number is still shown in text.
- **Speaking:** the `AnalyserNode` (FFT size 512) drives the field. Low frequencies push the radius out (breath), mid frequencies create travelling waves along latitude bands, high frequencies add sparkle (point size). A thin ring orbits with amplitude like a waveform.
- **Voice change:** colours cross-fade over 600 ms; the shape "re-forms" briefly, as if a new person stepped in.
- **Done:** the field settles back to idle over 1.2 s.

### 5.2 How it is built

- `src/visual/VoiceField.ts`: a plain class owning a `THREE.WebGLRenderer`, one `THREE.Points` with a custom `ShaderMaterial` (vertex shader does all motion; CPU only updates uniforms each frame: `uTime`, `uCohesion`, `uLow`, `uMid`, `uHigh`, `uColorA`, `uColorB`, `uPointer`).
- `src/visual/VoiceFieldView.tsx` (named `VoiceFieldIsland` in earlier drafts): React wrapper that receives the tool state as props; subscribes to the app's audio and engine state store (`src/core/store.ts`) and forwards values to the class.
- `src/visual/poster/voice-field-{dark,light}.webp`: pre-rendered posters (one per theme, about 30 KB) shown instantly and used as fallback.
- Presets: `hero` (home, localized), `compact` (tool pages, small, top of the tool card), `vote` (two side-by-side fields in the arena and Voice Match), `galaxy` (see 6.3; different geometry, same material code).

On light pages the cloud uses normal blending and darker shades (additive blending is invisible on a light background); posters are rendered by `scripts/make-posters.ts` (headless Chromium, needs `pnpm build` first) and committed.

### 5.3 Performance rules (mandatory)

- Load `three` and `VoiceField` only with a dynamic `import()` after `requestIdleCallback` (or 1.5 s timeout) **and** only if: WebGL2 is available, `navigator.deviceMemory` is ≥ 4 (or unknown), `prefers-reduced-motion` is not set, and `navigator.connection.saveData` is not true. Otherwise keep the poster, or the 2D fallback (5.4).
- Device pixel ratio capped at 1.5; 60 fps on desktop, 30 fps on mobile; render loop pauses when off-screen (IntersectionObserver) or tab hidden.
- **While a model is synthesizing on WebGPU, the field drops to 30 fps and half the points**, so the visual never slows inference. Measure with the speed lab (`SITE-PLAN.md` §1.1): the field must not cost more than 5% real-time factor.
- Budget: `three` core + field ≤ 160 KB gzipped, loaded after interaction-ready; not part of the initial JS budget (`docs/SEO.md` §7).
- WebGL context loss → swap to the 2D fallback silently.

### 5.4 2D fallback

A `<canvas>` 2D version: concentric rings of dots that scale and shimmer with the same audio values. About 4 KB of code. Used when WebGL is unavailable or the device is low-memory. With reduced motion: only the static poster, plus a simple level meter bar next to the Play button.

---

## 6. Signature interactions (the "wow" list)

Keep to these. Each is listed with the page it lives on and its fallback.

### 6.1 Live word glow (all tool pages)

While audio plays, the currently spoken word glows in the text area (accent underline + colour), and the sentence being spoken gets a soft highlight. Clicking any sentence replays from there.
- **Timing source:** engines that return word or phoneme durations use them (Phonon reports word timings [Search]; Kokoro's duration predictor may expose per-token durations, verify in its spike). Others: estimate per chunk by distributing the chunk's duration across words weighted by syllable count (simple heuristic in `src/core/timing.ts`). Label nothing; it just needs to look right.
- Implemented as an overlay `<div>` mirroring the textarea's text (same font metrics), so the real `<textarea>` stays editable and accessible.
- Reduced motion: highlight without transitions.

### 6.2 Download as a show (all tool pages)

First use of a model: a card states the size ("Kokoro · 82 MB · downloads once, then works offline") with a "Download and play" button. During download: the Voice Field assembles (5.1), a slim progress line, MB counter in mono, and an estimated time. Cancel is always visible. On completion, the first audio plays automatically (the user already pressed Play).

### 6.3 Voice Galaxy (`/voices/`)

Every voice as a star in a 3D space: **x = median pitch, y = speaking rate, z = model** (layers), colour = voice signature. Measured axes (`SITE-PLAN.md` §1.6), so the visual is real data.
- Hover (or tap) a star → it brightens, a label appears, a 2-second pre-rendered sample plays (muted until the user's first interaction with the page, per browser autoplay rules).
- Filters (language, gender as published, model, commercial use) make non-matching stars drift back and dim; matching stars pull forward.
- Click → side sheet with the voice card (samples, stats, license, "Use this voice").
- Camera: slow orbit when idle; drag to rotate; scroll-wheel zoom only when the pointer is over the canvas and the user clicked into it (never capture page scroll).
- **The full HTML table of voices is always rendered below the galaxy** (it is the SEO and accessibility version); on mobile the table is the primary view and the galaxy is a smaller 2D scatter.

### 6.4 Arena: battle, ratings, race (`/arena/`)

- **Battle (hero of the page):** two compact Voice Fields (preset `vote`) labelled **A** and **B**, each with a Play button; both must be played (or 3 s of each) before voting is enabled. Vote bar: `A is better · Tie · Both bad · B is better` (keys 1–4). On vote: the chosen field pulses, then both flip to reveal model + voice in their colours, with "+1 for Kokoro · Heart" and the pair's running score; "⚔ New battle" (key N) preloads the next pair during the reveal.
- **Mode switch** above the battle: `Quick battle` (recorded, instant; a category chip shows the sentence type, e.g. "Numbers") · `Your text` (text box; before generating, a line states what must be downloaded and its size, with models already on the device preferred) · `Side by side` (choose both models; banner "Not counted in the rankings").
- **Language** select (defaults to page/browser language); battles only within one language.
- **Live counter** in mono: "12,481 votes · 7 models · 9 languages", ticking up via the stats endpoint (polled at most every 60 s, cached).
- **Ratings table** directly under the battle: rank, model (colour dot), rating with confidence-interval whisker, votes, then speed/accuracy columns (below). Tabs per language and text category. Rows below the vote threshold show "Not enough votes yet (n/200)".

- **Speed race:** pick a device class (chips: "Budget laptop", "MacBook", "Mid-range Android", "iPhone"); bars for each model race to their measured time-to-first-audio, with a tiny waveform starting at the finish line. Replays when the device changes. The numbers are in the HTML table underneath.
- Votes go to `POST /api/vote` with `context: "arena-quick"`, `"arena-own"` (own text: length bucket only, never the text); side-by-side votes are not sent. Backend: `PLAN.md` §5.7.
- **Tricky-text grid:** rows = tricky inputs ("$1,250.50", "Dr. Smith", "03/04/2025"…), columns = models; each cell is a small waveform; hover scrubs, click plays. Cells with a detected misreading (from the accuracy lab) carry a small warning dot with the transcript on hover.
- **Device guide:** a matrix of browsers × models with pass rates from opt-in reports, coloured cells, "not enough data yet" where below the threshold.

### 6.5 Model pages: the "spec sheet"

A hero with the model's colour field (compact preset) and three big mono numbers (size, time to first audio on a mid-range laptop, languages). Voice grid with hover-to-preview tiles. Speed and accuracy charts animate in once. Status badge ("Maintained", "Archived upstream").

### 6.6 Robot voice generator: the lab bench

eSpeak NG plus effects, presented as a retro-futurist panel: an oscilloscope (2D canvas) showing the live waveform, four large knobs (Pitch, Speed, Metal = ring modulation, Crunch = bit-crush) plus an Echo toggle; knob turns preview instantly on a short loop. Presets: "Classic robot", "Space station", "Retro game", "Deep machine". Never named after a real person or a branded voice.

### 6.7 Read PDF aloud: the reading lamp

Drop a PDF anywhere on the page (whole-page drop zone glows). Pages render with pdf.js; the sentence being read is lit, everything else slightly dimmed, and the view follows the voice smoothly. A mini player sticks to the bottom of the document view. "Skip headers and footers" on by default.

### 6.8 Pronunciation: slow motion

Type a word → it is spoken twice (normal, then 0.6× speed) while the IPA chips light up in order. Compare chips: switch accents (e.g. US vs UK English) with the waveform morphing between them.

### 6.9 Audiobook maker: the bookshelf

Import an EPUB → chapters appear as book spines on a shelf. Generating fills each spine like a progress bar; finished spines can be played or downloaded individually or as a ZIP. Long jobs survive tab switching (Web Lock + resumable queue in IndexedDB).

### 6.10 Voice-over generator: the timeline

A script editor where each line is a clip on a horizontal timeline (voice colour per line, pause blocks between lines, drag to retime). Play the whole timeline with the playhead moving across; export one MP3/WAV or one file per line.

### 6.11 Page transitions

With Astro's `<ClientRouter />`, the site logo mark (a mini Voice Field ring), the page title and the tool surface carry `view-transition-name`s so they morph between pages. Fallback: normal navigation (no JS needed).

### 6.13 Voice Match ("find a voice you'll like more")

The way we collect most listener votes, framed as a service to the visitor, not a favour to us. Never "help us rank voices".

- **Offer:** a card in the space below the tool after the visitor's first generation finishes (never a pop-up, never during playback): "**Not sure this is the best voice for you? Find your match in 30 seconds.**" Also a button in the voice picker ("Find my voice") and a section on `/arena/`, model pages, language pages and localized homepages.
- **How it works:** 4–5 quick rounds. Each round plays the **same sentence** in two voices labelled only A and B (loudness-matched, random sides). The visitor taps the one they prefer (or "Can't tell"). Winner stays, a new challenger comes in. Candidates are voices in the current language, narrowed by optional chips the visitor sets first ("Female / Male / Either", "Calm / Lively", "Commercial use OK").
- **Which sentence: the visitor's own text by default.** Match takes the first sentence of what they typed (up to about 200 characters) and generates it **live in their browser** with each candidate voice. Nothing leaves the device.
  - Candidates come first from **models already downloaded** (switching voice within a model costs nothing: Kokoro alone has 54 voices), so the common case needs no download.
  - "Include other models" adds voices from models not yet downloaded, each showing its size ("+ Supertonic · 260 MB"); off by default on mobile data (`navigator.connection.saveData` or cellular).
  - Next round's two clips are generated while the visitor listens to the current one, so rounds feel instant. Models that are slow on this device (speed lab + measured RTF) are skipped or offered only as recorded samples.
- **Recorded fallback:** when nothing is downloaded yet, or Match is started outside the tool (arena, model and language pages), rounds use pre-recorded clips of a shared sentence instead, so it still works instantly with no download.
- **The payoff (why it feels useful):** a result card: "**Your match: Emma · Kokoro · British**. You chose it in 4 of 5 rounds." with the voices' colours, the reveal of every round's identities, a "Use this voice" button that switches the tool (and shows the download size if needed), and "Runner-up: …". Optional last round: "Your match vs the voice you used" so they can confirm the switch.
- **Visuals:** two compact Voice Fields (preset `vote`) side by side; the chosen one pulses, the other fades; the result card reveals with the winner's colour bloom.
- **Honest disclosure** under the card: "Your picks are saved anonymously (voices and sentence only) and improve the public ranking." Link to `/privacy/`.
- **Data rules:** every round is a blind vote and is stored like an arena vote, with `context: "match-own"` (visitor's text: we store only a length bucket, never the text) or `"match-recorded"`. The optional final round against the visitor's current voice is **not** counted (they may recognise their own voice). Votes from Match and from arena battles are reported together and separately in `/methodology/`.
- **Audio needed:** (1) every voice's preview sample uses the **same 3 sentences per language**, so previews double as Match fallback clips: about 3 × number of voices (≈ 1–2 k short MP3s, ≈ 50 MB); (2) arena Quick battles use **about 30 sentences per language across categories**, rendered for a curated subset (the 3 best-rated voices per model per language, refreshed as ratings change): at most about 6 k clips, ≈ 180 MB. Both on R2 (free tier is 10 GB), generated by the samples lab (`docs/BUILD.md` step 12a).

### 6.12 Small delights (cheap, optional)

- The favicon becomes a tiny animated level meter while audio is playing (canvas → `link[rel=icon]`, throttled to 4 fps).
- Keyboard: `Ctrl/Cmd+Enter` = speak, `Space` (outside text inputs) = play/pause, `?` = shortcut sheet.
- Copy-to-clipboard of attribution text flashes a check mark.

---

## 7. The tool (core component) in detail

Used by home, localized pages, language pages, model pages ("Try it") and as the base of the task tools.

### 7.1 Layout (desktop)

```
┌───────────────────────────────────────────────────────────┬────────────┐
│ [Voice Field: hero preset, behind/above the card]          │  RIGHT     │
│ ┌──────────────────── tool surface (radius 28) ─────────┐ │  RAIL      │
│ │ Voice chip ▾  (colour dot · name · model · language)  │ │  context   │
│ │ ┌───────────────────────────────────────────────────┐ │ │  panel     │
│ │ │ textarea (with word-glow overlay)                 │ │ │  (house /  │
│ │ │                                                   │ │ │  later ad, │
│ │ └───────────────────────────────────────────────────┘ │ │  sticky)   │
│ │ chars 312/10,000 · Speed ─●── 1.0× · [More ▾]        │ │            │
│ │ ( ▶ Speak )   ⬇ MP3   ⬇ WAV   · "Runs on your device" │ │            │
│ └───────────────────────────────────────────────────────┘ │            │
│ status line: "Generated 12.4 s of audio in 2.1 s (WebGPU)" │            │
└───────────────────────────────────────────────────────────┴────────────┘
```

Mobile: Voice Field compact above the card; card full width; a **sticky mini-player** appears at the bottom only while audio is playing or generating (Play/Pause, progress, Download). The mini-player is never shared with an ad.

### 7.2 Choosing a voice (voice-first, model visible)

**Decision:** visitors choose a **voice**; the model is a property of the voice, always visible, never a separate first step. Most visitors do not know what "Kokoro" or "Piper" is; they want "a natural British female voice". Developers and model-curious visitors can still choose by model in one tap.

**The voice chip** (top of the tool): `● Heart · Kokoro · English (US)`. Tapping it opens the picker (a modal side sheet on desktop and mobile: one component, native focus trap; a popover can replace it later if testing shows a need).

**The picker:**
- **Search box** (matches voice name, model, language, accent).
- **Language** select at the top (defaults to the page language: English on `/`, German on `/de/` …). Only voices that speak it are listed.
- **Model tabs** under it: `All · Kokoro · Supertonic · KittenTTS · Phonon · Piper · Pocket TTS`, showing only models that have voices in the chosen language. "All" is the default; choosing a tab is the "pick a model first" path.
- **Filter chips:** gender as published, accent, "Commercial use OK", "Small download", "Fast on this device" (from the speed lab + device detection).
- **List, grouped by model** (group header: model name, download size, a speed hint for this device such as "Fast here" / "Slow here", and "Downloaded ✓" once cached). Rows: colour dot, voice name, accent, a preview ▶ (pre-rendered sample: no model download needed), commercial-use badge.
- **Top of the list:** "Recently used" (built, step 7) and "Recommended for {language}" (best-rated by our listener panel; added when the Arena has ratings). The "Fast on this device" filter also waits for the speed lab data.
- **Download cost is per model, not per voice:** once a model is cached, all its voices are instant; the picker makes this visible ("Downloaded ✓"), which nudges people toward voices they already have.
- Pages preset the picker: model pages open on their model's tab; language pages on their language; `?voice=<model>:<voiceId>` selects a voice (used by "Use this voice" links).

### 7.3 States (all must be designed and built)

| State | What the user sees |
|---|---|
| Idle, model cached | Play enabled; Voice Field idle |
| Idle, model not cached | Play shows "Download 82 MB and speak"; size visible before click |
| Downloading | Field assembles; progress line, MB counter, ETA, Cancel |
| Preparing (session build, GPU self-check) | "Getting the voice ready…" with indeterminate shimmer; Cancel |
| Generating, first chunk not yet ready | Pulsing Play ring; "Starting…" |
| Playing (more chunks coming) | Field speaking; word glow; pause/stop; progress shows generated vs played |
| Done | Download buttons emphasised; status line with measured speed |
| GPU self-check failed → CPU | Toast: "Your graphics card produced noise with this model, switched to the processor. Slower, but it works." Link to details |
| Slow device (measured RTF > 1) | Inline note: "This voice is slow on your device. Try {smaller voice} (3× faster here)." with one-click switch |
| Out of memory / storage full | Clear message + "Free up space" (opens the downloaded-models manager) |
| Offline with cached model | Works; small "Offline" badge |
| Offline without model | "Connect to download this voice once" |
| Error (unknown) | Message, "Try again", "Use another voice"; error code for bug reports |

### 7.4 Settings that differ by model

Every model has different controls. The tool never hard-codes them: it renders what the **registry** says each model supports (`settings` in `registry/models.json`, `PLAN.md` §5.3). Each setting has `key`, `label` (i18n key), `type` (`range` | `select` | `toggle`), limits, `default`, `tier` (`main` or `advanced`) and an optional `help` line.

**Two places for settings:**
1. **Main bar (always visible):** at most two `main` settings, normally **Speed**, plus **Language/accent** where a voice speaks several (e.g. Supertonic, Kokoro's British vs American voices are separate voices, so not needed there). Speed is offered by almost every engine; if a model lacks it, the slider is hidden, not disabled.
2. **"More" panel** (collapsed by default): all `advanced` settings of the **current model only**, with a header "Kokoro settings" and a "Reset to defaults" link. Then the general options that apply to every model: output format (MP3 bitrate / WAV), pause between sentences, "Downloaded voices" manager (sizes, delete), device info ("Using WebGPU on Apple M2") and "Use processor instead of graphics card".

**Expected settings per engine** (confirm in each spike, `docs/spikes/<model>.md`, and record exact ranges in the registry) [Unverified until the spikes]:

| Engine | Main | Advanced |
|---|---|---|
| Kokoro | Speed | – (voice blend could come later) |
| Supertonic 3 | Speed, Language | Quality steps (more steps = better, slower) |
| KittenTTS 2 | Speed | – |
| Phonon 31m | Speed | – |
| Piper | Speed (`length_scale`) | Expressiveness (`noise_scale`), Rhythm variation (`noise_w`) |
| Pocket TTS | – (speed only if supported) | Variation (temperature) |
| eSpeak NG (robot tool) | Speed, Pitch | Effects live in the robot tool's own panel (DESIGN §6.6) |

Settings use plain-language labels ("Expressiveness"), never raw parameter names; the raw name appears in the help line for developers.

**When the visitor switches to a voice of a different model:**
- Settings are **remembered per model** (`localStorage`, key `settings:<modelId>`), so going back restores them.
- **Speed carries over** when both models support it (clamped to the new model's range); other settings do not carry over.
- The "More" panel animates its contents (`layout` transition) to the new model's controls; a small one-line note appears for 3 s if a setting the visitor had changed does not exist in the new model ("Pitch isn't available for Kokoro").
- If the new model is not downloaded yet, the Speak button shows its size ("Download 82 MB and speak"), see §7.3.

**Tests:** a unit test renders the panel for every model in the registry and checks that every setting key the adapter accepts is in the registry and vice versa (the adapter contract suite rejects unknown keys).

## 8. Page-by-page design

For each page: hero, sections in order, interactive elements, and slot zones (`Z-*` names defined in `docs/ADS.md`). All copy is short; numbers come from data files.

### 8.1 Home `/`

1. **Hero + tool** (tool layout): display H1 "Free text to speech you can *see*", sub-line "Natural voices that run in your browser. No sign-up, no upload, no limits." The tool with the hero Voice Field. Rail: context panel (`Z-RAIL`).
2. **Proof strip:** three measured numbers in mono, animated count-up once (e.g. voices tested, languages, median time to first audio).
3. **Meet the voices:** horizontal strip of 12 featured voice tiles (colour, name, accent, play preview); "See all voices" → `/voices/`.
4. `Z-INLINE-1`
5. **How it works (visual, 3 steps):** "Pick a voice → it downloads once → speech is made on your device", each with a tiny animated diagram; links to methodology.
6. **Arena teaser:** a mini Quick battle (one round, then "Keep battling → /arena/") next to the top 5 rows of the ratings.
7. **Tools grid:** 5 tool cards with micro-animations on hover (oscilloscope wiggle, PDF page flip, IPA chips, bookshelf, timeline).
8. `Z-INLINE-2`
9. **Languages:** chips for languages with tested voices, linking to language pages and localized tools.
10. **FAQ** (only real questions; see `docs/SEO.md` §5).
11. Footer.

### 8.2 Localized tools `/de/` `/es/` `/pt/` `/fr/`

Same as home, fully translated, default voices for that language, sections 2–9 using that language's data (coverage, tricky text in that language). No English left in the UI.

### 8.3 Model pages `/models/<model>/` (data layout)

1. Hero: model name (H1), one-line verdict, compact Voice Field in model colour, three spec numbers, status badge, license badge.
2. "Try it": the tool, preset to the model.
3. **Voices grid** (anchors per voice, hover preview, measured stats, grade if published).
4. `Z-INLINE-1`
5. Speed chart (device × backend) + table.
6. Accuracy by category + tricky-text row for this model.
7. Languages and device support (with field data).
8. `Z-INLINE-2`
9. License box (copyable attribution).
10. Status and versions.
11. Run it yourself (code block with copy button).
12. Related models (cards).

### 8.4 Voices `/voices/`

Hero (H1 "Every free TTS voice, measured"), filter bar (sticky under the header), **Voice Galaxy** (6.3), then the full sortable table, `Z-INLINE-1` after the first 30 table rows on mobile, rail with `Z-RAIL` on desktop.

### 8.5 Language pages `/spanish-text-to-speech/` etc.

Tool layout with the tool preset to the language, then: "Best voices for Spanish" ranked list with previews, accuracy table for the language, tricky-text examples in Spanish, dialect notes, links to the localized tool (`/es/`) and pronunciation tool. Slots: `Z-RAIL`, `Z-INLINE-1` after the ranked list.

### 8.6 Arena `/arena/`

Hero: the battle (6.4) with mode switch and live counter. Then: ratings table (tabs: language, category) → main ranking table (filters: language, device, commercial use, runs on phones) → `Z-INLINE-1` → duel/vote → tricky-text grid → `Z-INLINE-2` → device guide → methodology summary and CSV download.

### 8.7 Licenses `/licenses/`

Data layout. Searchable, filterable table (voice, model, license, commercial use, attribution), sticky filter bar; then short license sections with anchors. `Z-INLINE-1` between the table and the explainers. Calm page; no 3D.

### 8.8 Tools

Each uses the tool layout, its signature interaction (6.6–6.10), a short "how to" (3 steps max), real FAQ, and related tools. Slots: `Z-RAIL` (desktop), `Z-INLINE-1` below the tool's output area, never inside the work surface.

### 8.9 Methodology, about, privacy, terms

Reading layout, no 3D. Methodology has collapsible protocol sections, data download cards and the changelog list. Slots: `Z-INLINE-1` only on methodology (none on privacy and terms).

---

## 9. Global components

- **Header:** logo (mini ring that pulses with audio), nav: Voices · Models ▾ · Arena · Tools ▾ · Languages ▾; language switcher (only links to localized tool pages); theme toggle. Becomes compact on scroll. Mobile: menu sheet.
- **Footer:** columns (Product, Models, Tools, Languages, Data, About), "Runs on your device" statement, source code link (GPL), licenses link, privacy, terms.
- **AudioPlayer** (for pre-rendered samples): round play button with progress ring, waveform thumbnail (pre-computed peaks JSON), duration in mono.
- **DataTable:** server-rendered `<table>` with sticky header, client-side sort/filter enhancement, mobile card view.
- **Chart primitives:** BarChart, DotPlot, Matrix (heatmap), Sparkline; all SVG, rendered at build with real data, animated on first view.
- **Badge** (license, status, commercial use), **Toast**, **Sheet/Popover**, **Tabs** (content in DOM), **Tooltip**, **CopyButton**, **Knob**, **Slider**.
- **AdSlot** (see `docs/ADS.md`): reserves space, renders a house panel until ads are on.

---

## 10. Accessibility (WCAG 2.2 AA, mandatory)

- Everything keyboard-operable with visible focus rings (2 px `--accent` + 2 px offset).
- Canvas/WebGL elements are `aria-hidden`; all their information exists in DOM text or tables. The Voice Galaxy table is the accessible equivalent.
- Live regions announce state changes ("Downloading 40%", "Playing", "Done") politely, throttled.
- Word glow does not rely on colour alone (underline + weight).
- Touch targets ≥ 44 px. Text resizable to 200% without loss.
- `axe` checks in CI on every page and every tool state (`docs/BUILD.md`).

---

## 11. Performance budgets (enforced in CI, see `docs/SEO.md` §7)

| Metric (mobile, mid-range, 4G) | Budget |
|---|---|
| Largest Contentful Paint | ≤ 2.0 s (the H1 text or poster, never the WebGL canvas) |
| Cumulative Layout Shift | ≤ 0.05 (slot zones reserve their size) |
| Interaction to Next Paint | ≤ 200 ms |
| JS before interaction (gzipped) | ≤ 120 KB on content pages, ≤ 200 KB on tool pages |
| 3D bundle (lazy) | ≤ 160 KB gzipped |
| Fonts | ≤ 90 KB total preloaded |
| Engine code and model files | loaded only after the user chooses to speak |
