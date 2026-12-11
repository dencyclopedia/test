/**
 * The only place in `src/` where the brand name and domain appear as literals.
 * Everything else imports from here (CLAUDE.md, docs/BUILD.md step 1).
 */

export const SITE_NAME = "OpenTTS";
export const DOMAIN = "opentts.app";
export const SITE_URL = `https://${DOMAIN}`;

/** Ads stay off until the owner decides (docs/ADS.md). */
export const ADS_ENABLED = false;

/** Public R2 bucket (model weights and pre-rendered samples) on a custom domain. */
export const R2_BASE = `https://models.${DOMAIN}`;

/**
 * Where the browser downloads model files from. Until the custom models domain is attached to the
 * bucket, the site's own Worker serves them from the same bucket at /models/ (same origin, no CORS).
 */
export const MODELS_BASE = (): string =>
  typeof location !== "undefined" ? `${location.origin}/models` : R2_BASE;

/** Same-origin API Worker (votes, run reports). */
export const API_BASE = "/api";

export const LOCALES = ["en", "de", "es", "pt", "fr"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "en";

export const REPO_URL = "https://github.com/dencyclopedia/opentts";

/** Longest text the tool accepts, in characters. */
export const TOOL_TEXT_LIMIT = 10_000;
