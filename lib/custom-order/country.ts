// Delivery country of a custom order: a two-letter code when we know it, or the
// name the customer typed after choosing "Other".

import { COUNTRY_OPTIONS } from "@/lib/checkout/address";

/** Countries with their own delivery price (lib/checkout/shipping.ts) that the list leaves out. */
const EXTRA_CODES = [
  "NG", "AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "GR", "HU", "IT", "LV", "LT",
  "LU", "MT", "NL", "PL", "PT", "RO", "SK", "SI", "ES", "SE",
];
const LISTED = COUNTRY_OPTIONS.filter((o) => o.value !== "Other");
const names = new Intl.DisplayNames(["en"], { type: "region" });

const CODE_BY_NAME = new Map<string, string>([
  ...EXTRA_CODES.map((c): [string, string] => [(names.of(c) ?? c).toLowerCase(), c]),
  ...LISTED.map((o): [string, string] => [o.label.toLowerCase(), o.value]),
  ["uk", "GB"], ["usa", "US"], ["czech republic", "CZ"], ["holland", "NL"], ["the netherlands", "NL"],
]);
const KNOWN_CODES = new Set([...EXTRA_CODES, ...LISTED.map((o) => o.value)]);

/** "Spain" → "ES", "ie" → "IE", "Japan" → "Japan". Empty stays empty. */
export function normaliseCountry(raw: string): string {
  const value = raw.trim();
  if (KNOWN_CODES.has(value.toUpperCase())) return value.toUpperCase();
  return CODE_BY_NAME.get(value.toLowerCase()) ?? value;
}

/** "ES" → "Spain"; a typed name is returned as it is. */
export function countryLabel(country: string | null | undefined): string {
  if (!country) return "";
  const listed = LISTED.find((o) => o.value === country);
  if (listed) return listed.label;
  return KNOWN_CODES.has(country) ? names.of(country) ?? country : country;
}

/** How a saved country fills the select + "Which country?" pair. */
export function splitCountry(country: string | null | undefined): { country: string; otherCountry: string } {
  if (!country) return { country: "IE", otherCountry: "" };
  return LISTED.some((o) => o.value === country)
    ? { country, otherCountry: "" }
    : { country: "Other", otherCountry: countryLabel(country) };
}
