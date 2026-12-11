# Ads plan: built in from day one, switched on later

**Read with:** `docs/DESIGN.md` (layout and slot zone names), `docs/SEO.md` (Core Web Vitals budgets), `PLAN.md` §10 (privacy wording with ads).
**Decision (owner, 2026-12-10):** no display ads at launch. The design must still be ready for ads, so that switching them on later changes **no layout, no page code and no Core Web Vitals scores**, only a config flag and a script.
**Goal when ads are on:** the most revenue per visit that does not irritate visitors, hurt search rankings or break the tool.

Facts about ad networks' rules below are marked [Verify] where they come from memory or general knowledge; check each against the network's current policy pages before switching ads on.

---

## 1. Principles

1. **The tool is sacred.** No ad inside the tool surface, between the text box and the Play/Download buttons, inside the mini-player, inside pop-ups/sheets, or over the Voice Field. Accidental clicks get accounts banned and annoy users [Verify: AdSense "encouraging accidental clicks" policy].
2. **Earn from time, not from clutter.** Visitors to this site stay for a while (listening, generating, reading data). Revenue comes from a few **highly viewable, long-lived** placements (sticky rail, mobile anchor) rather than many small ones.
3. **Reserve every slot's space from the first build.** Each slot zone is in the layout from day one, filled with a useful "house panel" of identical size. Turning ads on swaps the content of the box, never its size: no layout shift (CLS ≤ 0.05).
4. **Load ads after the page and never during synthesis start-up.** Ad scripts load after the page is interactive and are lazy per slot (only when within about one viewport). They must not compete with the first model download.
5. **No pop-ups, interstitials, vignettes, auto-play video ads or anti-adblock walls.** Even if they pay more short-term, they cost search rankings and trust (Google's intrusive-interstitial guidance) and contradict the brand.
6. **Ad density limit:** at most one ad visible in the viewport at a time on mobile (excluding the anchor), at most two on desktop (rail + one in-content). Ad content never more than about 30% of any viewport.

---

## 2. Slot zones (names used in code and in `docs/DESIGN.md`)

| Zone | Where | Desktop size | Mobile size | Behaviour |
|---|---|---|---|---|
| `Z-RAIL` | Right rail (300 px column), from 1280 px wide | 300×600 (fallback 300×250) | not shown | **Sticky** within the rail (`position: sticky; top: 96px`), so it stays visible while the user works. The best earner on desktop |
| `Z-INLINE-1` | Between two content sections, after the first major block below the tool or hero | 728×90 only (reserved 90 px; 970×250 is not reserved because it would cause layout shift, decided in build step 4) | 300×250 or 336×280 | Lazy; never directly under the tool's buttons (≥ 160 px gap or a section heading in between) |
| `Z-INLINE-2` | Further down long pages (home, model pages, leaderboard) | same as above | same | Lazy; only on pages taller than about 3 viewports |
| `Z-ANCHOR` | Bottom of the viewport, mobile only | – | 320×50 / 320×100 anchor | Dismissible; **hidden while the mini-player is visible** (they never stack); hidden on the PDF reader and voice-over timeline while they are active |
| `Z-TABLE` | Inside long tables (voices, licenses, leaderboard) on mobile, after row 30 | – | 300×250 | Full-width row; never between a row and its expanded details |

### Per page

| Page | Z-RAIL | Z-INLINE-1 | Z-INLINE-2 | Z-ANCHOR | Z-TABLE |
|---|---|---|---|---|---|
| Home, localized tools | ✓ | ✓ (after proof strip/voices) | ✓ (after tools grid) | ✓ | – |
| Language pages | ✓ | ✓ (after "best voices") | – | ✓ | – |
| Model pages | ✓ | ✓ (after voices grid) | ✓ (after accuracy) | ✓ | – |
| Voices | ✓ | – | – | ✓ | ✓ |
| Arena | ✓ | ✓ (after the ratings table, never between battle and vote buttons) | ✓ (after tricky text) | ✓ (hidden while a battle clip plays) | ✓ |
| Licenses | ✓ | ✓ (between table and explainers) | – | ✓ | ✓ |
| Robot voice, pronunciation | ✓ | ✓ (below output) | – | ✓ | – |
| Read PDF aloud, audiobook, voice-over | ✓ | ✓ (below the work surface, only before a file is loaded) | – | ✗ while working | – |
| Methodology | ✓ | ✓ | – | ✓ | – |
| About, privacy, terms, 404 | ✗ | ✗ | ✗ | ✗ | ✗ |

---

## 3. House panels (what fills the slots until ads are on)

Same dimensions as the ad they stand in for; useful, never fake ads.

| Zone | House panel content (rotates by page) |
|---|---|
| `Z-RAIL` | "Your device" card (detected backend, a recommended fast voice for this device, cached voices and sizes); or "Fastest voices on your kind of device" from the speed lab |
| `Z-INLINE-*` | A measured fact card ("Kokoro reads dates correctly 92% of the time; Supertonic 98%"); a vote prompt linking to the duel; "New: voice added" from the changelog |
| `Z-ANCHOR` | Not rendered until ads are on (no house content; it would just be clutter) |
| `Z-TABLE` | "Compare these in the arena" card |

House panels are also what shows when an ad does not fill (no-fill) or when an ad blocker is active, so the layout never collapses and the page still looks designed.

---

## 4. The `AdSlot` component (build it at the start, `docs/BUILD.md`)

```tsx
// src/components/ads/AdSlot.tsx  (React island only when ads are on; plain Astro otherwise)
type Zone = 'rail' | 'inline' | 'anchor' | 'table';
<AdSlot zone="inline" id="home-inline-1" house={<FactCard … />} />
```

Behaviour:
- Server-renders a box with fixed `min-height` per breakpoint (from the table in §2) and the house panel inside.
- If `ADS_ENABLED` (from `src/site.config.ts`, also overridable by an environment variable at build) is `false`: that is all. No ad script anywhere.
- If `true`: when the box comes within 1 viewport (IntersectionObserver, `rootMargin: 100%`), request the ad for that slot; on fill, cross-fade from the house panel to the ad inside the same box; on no-fill, keep the house panel.
- Label every ad "Advertisement" in `--text-faint` 11 px above the box (counts inside the reserved height).
- Never more than one `AdSlot` of zone `inline` within 1.5 viewports of another.
- `Z-ANCHOR` listens to the app store: hidden while `player.visible` or a work-surface tool is active.
- Refresh: **no** timed refresh at launch. If the network supports viewability-based refresh within its policy, consider it only for `Z-RAIL`, minimum 30 s of continuous visibility [Verify the network's refresh rules].

---

## 5. Choosing the network (when switching ads on)

| Stage | Option | Notes |
|---|---|---|
| First | **Google AdSense** with manual units placed in our zones (not Auto ads, which would insert ads wherever it likes, including near the tool) | Easiest approval; requires a privacy policy, real content and navigation [Verify current approval requirements] |
| Alternative / later | **Ezoic** | You appear to have an Ezoic account (an Ezoic connector is configured in your tools). Ezoic can serve into existing placeholders; configure it to use only our zones and disable its layout testing that adds new positions [Verify Ezoic's placeholder setup and minimums] |
| At scale | Premium managed networks (e.g. Mediavine, Raptive) | Higher RPMs; traffic minimums apply (tens of thousands of sessions or pageviews a month) [Verify current thresholds] |

Whatever network: it must allow us to fix placements to our zones and disable interstitials, vignettes, in-content auto-insertion and auto-play video.

---

## 6. Compliance work required before switching on

- **Consent:** a Google-certified consent management platform (CMP) for visitors from the EEA, UK and Switzerland is required by AdSense/Ad Manager [Verify]. Choose one with a small script and our styling; show it only to those regions. Without consent: non-personalised or limited ads per network rules.
- **`ads.txt`** at the domain root (static file in `public/`), with the network's line(s).
- **Privacy page** updated: ad network named, what it may collect, cookie/consent explanation, opt-out links (`PLAN.md` §10: "never uploaded **by us**").
- **Privacy test with ads on** (`PLAN.md` §9.4): automated check that no network request contains the typed text.
- **Content Security Policy:** add only the network's required domains; keep `script-src` otherwise strict.
- **Core Web Vitals re-check** with ads on (Lighthouse CI + field data): CLS must stay ≤ 0.05, LCP ≤ 2.0 s, INP ≤ 200 ms.

---

## 7. Making the most of it (without irritation)

Revenue per visit = pages per visit × viewable ad impressions per page × price per impression. The plan improves each honestly:

- **Price (RPM) depends on visitor country.** German, French and US visitors earn roughly 2–6× Indian visitors (CPC data: DE about $1.40, FR $1.20, ES $0.80, BR $0.50, IN $0.25; `SITE-PLAN.md` §3.2). The localized pages for Germany and France are therefore worth extra care.
- **Viewability:** the sticky rail and mobile anchor are visible for most of a session; tools keep people on the page for minutes. These two zones should carry most revenue.
- **Pages per visit:** strong internal links (every model page → voices, leaderboard, related tools; tools → best voices) and the arena ("New battle") raise pages per visit naturally.
- **Do not chase density.** More slots lower each slot's viewability and price, and hurt Core Web Vitals. Add a slot only if data shows the page's viewability stays above about 70%.
- **Measure per zone and page type** once live: RPM, viewability, CLS from field data. Remove any zone with low viewability rather than adding more.

---

## 8. Switch-on checklist (do this later, as one task)

1. Pick the network (§5) and get approved.
2. Add the CMP, `ads.txt`, CSP entries, privacy page text (§6).
3. Set `ADS_ENABLED=true` in a preview deployment only.
4. Run: privacy test, Lighthouse CI, CLS check per page type, manual check of every page on mobile and desktop (no ad near the tool controls; anchor hides when the mini-player shows).
5. Deploy to production. Watch Search Console Core Web Vitals and network reports for 4 weeks; remove any zone that underperforms.
