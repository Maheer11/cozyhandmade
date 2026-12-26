// What is saved about a new subscriber besides their email: country and region
// (Vercel's estimate from the internet connection) and a short device label.
// Never the IP address, city, coordinates or the full User-Agent. A missing or
// odd value becomes null and never stops a signup.

export interface SignupDetails {
  /** Two-letter code, e.g. "IE". */
  country: string | null;
  /** ISO 3166-2 region code without the country, e.g. "L" or "LA". */
  region: string | null;
  /** e.g. "iPhone, Safari". */
  device: string | null;
}

export const NO_DETAILS: SignupDetails = { country: null, region: null, device: null };

export const UNKNOWN_DEVICE = "Unknown device";

/** Codes that mean "couldn't tell". */
const UNKNOWN_COUNTRIES = new Set(["XX", "ZZ"]);

export function detailsFromHeaders(headers: Headers): SignupDetails {
  const rawCountry = headers.get("x-vercel-ip-country")?.trim().toUpperCase() ?? "";
  const country = /^[A-Z]{2}$/.test(rawCountry) && !UNKNOWN_COUNTRIES.has(rawCountry) ? rawCountry : null;
  const rawRegion = headers.get("x-vercel-ip-country-region")?.trim().toUpperCase() ?? "";
  // A region code means nothing without its country.
  const region = country && /^[A-Z0-9]{1,3}$/.test(rawRegion) ? rawRegion : null;
  return { country, region, device: deviceLabel(headers.get("user-agent")) };
}

// Order matters: the first match wins. (iPads on their default setting call
// themselves Macs, so those are saved as "Mac".)
const DEVICES: [RegExp, string][] = [
  [/iPhone|iPod/, "iPhone"],
  [/iPad/, "iPad"],
  [/Android.*Mobile/, "Android phone"],
  [/Android/, "Android tablet"],
  [/Windows NT/, "Windows computer"],
  [/CrOS/, "Chromebook"],
  [/Macintosh/, "Mac"],
  [/Linux/, "Linux computer"],
];

// In-app browsers first (links are shared there), then browsers that also
// mention Chrome or Safari, then those two.
const BROWSERS: [RegExp, string][] = [
  [/Instagram/, "Instagram"],
  [/WhatsApp/, "WhatsApp"],
  [/FBAN|FBAV|FB_IAB/, "Facebook"],
  [/Edg(?:e|A|iOS)?\//, "Edge"],
  [/OPR\/|OPiOS\/|OPT\//, "Opera"],
  [/SamsungBrowser\//, "Samsung Internet"],
  [/Firefox\/|FxiOS\//, "Firefox"],
  [/Chrome\/|CriOS\//, "Chrome"],
  [/Version\/.*Safari\//, "Safari"],
];

const find = (list: [RegExp, string][], ua: string) => list.find(([pattern]) => pattern.test(ua))?.[1];

/** A label made only of the words above, so nothing from the header is stored. */
export function deviceLabel(userAgent: string | null): string | null {
  const ua = userAgent?.trim().slice(0, 1000);
  if (!ua) return null;
  const device = find(DEVICES, ua);
  if (!device) return UNKNOWN_DEVICE;
  const browser = find(BROWSERS, ua);
  return browser ? `${device}, ${browser}` : device;
}
