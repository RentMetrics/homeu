/**
 * Google Analytics, on public pages only.
 *
 * Google's script reports the full page address, and on these properties it ignores the page_location and
 * page_referrer overrides (checked against the live tag, 2026-12-31). So instead of trimming addresses, we only
 * run it where the address is safe to report:
 *   - the real site (never localhost or previews),
 *   - a page listed below, with nothing in the query string except campaign tags,
 *   - no opt-out cookie and no Global Privacy Control signal.
 * If the visitor moves anywhere else in the same page load, it is switched off before the address changes and
 * stays off until the next full load. Advertising features are always denied.
 *
 * Adding a page? List it only if its address can't hold a token, an ID or anything personal.
 */
export const GA_ID = "G-VSDRJF7NPQ";
const HOSTS = new Set(["www.homeu.co"]);
const PAGES = new Set(["/", "/landing", "/contact", "/privacy", "/terms", "/security", "/data-retention"]);
/** Campaign tags. */
const SAFE_PARAM = /^(utm_[a-z_]+|gclid|gbraid|wbraid|fbclid|msclkid|ttclid|ref|_gl)$/;
const OPT_OUT_COOKIE = "privacy_optout";

/** EU and EEA countries, the UK and Switzerland. */
const OPT_IN_REGIONS = ["AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR", "DE", "GR", "HU", "IE", "IT", "LV", "LT", "LU", "MT", "NL", "PL", "PT", "RO", "SK", "SI", "ES", "SE", "IS", "LI", "NO", "GB", "CH"];

type GaWindow = Window & { dataLayer?: unknown[] } & Record<`ga-disable-${string}`, boolean | undefined>;

export function isMeasurable(url: URL): boolean {
  const path = url.pathname.replace(/\/+$/, "") || "/";
  if (!HOSTS.has(url.hostname)) return false;
  if (!PAGES.has(path)) return false;
  // An "@" means someone put an email address in a campaign tag.
  return [...url.searchParams].every(([key, value]) => SAFE_PARAM.test(key) && !value.includes("@"));
}

export function gpcOn(): boolean {
  return (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl === true;
}

/** True when the visitor turned analytics off here, or their browser sends Global Privacy Control. */
export function analyticsOptedOut(): boolean {
  return gpcOn() || document.cookie.split("; ").includes(`${OPT_OUT_COOKIE}=1`);
}

/** The browser reports the previous page too, so don't start straight after one of our private pages. */
function cameFromPrivatePage(): boolean {
  if (!document.referrer) return false;
  const from = new URL(document.referrer);
  return HOSTS.has(from.hostname) && !isMeasurable(from);
}

let state: "idle" | "on" | "off" = "idle";

function stop() {
  if (state !== "on") return;
  state = "off";
  (window as unknown as GaWindow)[`ga-disable-${GA_ID}`] = true; // Google's documented off switch
}

/** True once the visitor has left the public pages with Google's script still in memory. */
export function needsCleanLoad(): boolean {
  return state === "off" && !isMeasurable(new URL(window.location.href));
}

/** Call on every page view. Loads the tag once; Google counts later in-page navigation itself. */
export function startGoogleAnalytics() {
  if (state !== "idle" || analyticsOptedOut()) return;
  if (!isMeasurable(new URL(window.location.href)) || cameFromPrivatePage()) return;
  state = "on";

  // These must be in place before Google's script adds its own history listeners.
  for (const method of ["pushState", "replaceState"] as const) {
    const original = window.history[method];
    window.history[method] = function (this: History, data: unknown, unused: string, url?: string | URL | null) {
      if (url != null && !isMeasurable(new URL(url, window.location.href))) stop();
      return original.call(this, data, unused, url);
    };
  }
  window.addEventListener("popstate", () => {
    if (!isMeasurable(new URL(window.location.href))) stop();
  });

  const w = window as unknown as GaWindow;
  const layer = (w.dataLayer ??= []);
  // gtag.js only understands the `arguments` object, not an array.
  const gtag: (...args: unknown[]) => void = function () {
    // eslint-disable-next-line prefer-rest-params
    layer.push(arguments);
  };
  const noAds = { ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied" };
  gtag("consent", "default", { ...noAds, analytics_storage: "granted" });
  // Places where analytics cookies need opt-in: Google gets cookieless counts only.
  gtag("consent", "default", { ...noAds, analytics_storage: "denied", region: OPT_IN_REGIONS });
  gtag("js", new Date());
  gtag("config", GA_ID, { allow_google_signals: false, allow_ad_personalization_signals: false });

  const script = document.createElement("script");
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${GA_ID}`;
  document.head.appendChild(script);
}

/** Turn analytics off in this browser and remove the cookies Google set. */
export function optOutOfAnalytics() {
  stop();
  document.cookie = `${OPT_OUT_COOKIE}=1; Path=/; Max-Age=${60 * 60 * 24 * 365 * 2}; SameSite=Lax; Secure`;
  const domain = window.location.hostname.replace(/^www\./, "");
  for (const pair of document.cookie.split("; ")) {
    const name = pair.split("=")[0];
    if (name === "_ga" || name.startsWith("_ga_")) document.cookie = `${name}=; Path=/; Domain=${domain}; Max-Age=0`;
  }
}

export function optBackInToAnalytics() {
  document.cookie = `${OPT_OUT_COOKIE}=; Path=/; Max-Age=0`;
}
