// The "Have it made for you" tag at the top of the phone and tablet homepage
// (owner's decision, 2026-12-26). Edit this file to change what customers
// can pick; components/home/CustomOrderTag reads everything from here.
//
// The rows read as one sentence:
//   "I'd like a [Chunky throw] in [wine red] for [myself] and I need it [any time]."
//
// The piece row is NOT here: it lists the pieces from Admin → Custom pieces,
// plus "Something else". "Ask for this piece" opens that piece's page with
// these choices already filled in (lib/custom-order/draft.ts prefillDraft).
//
// Each option has:
//   value   what the customer sees in the list
//   swatch  (colour row only) the dot's colour: any CSS colour or gradient.

import type { WhenOption } from "@/config/custom-pieces";

export interface CustomOrderOption {
  value: string;
  swatch?: string;
}

/**
 * Her yarn colours. Placeholder list (the 8 from the first tag design) until
 * the owner sends her real yarn colours (owner's decision, 2026-12-26).
 */
export const YARN_COLOURS: readonly CustomOrderOption[] = [
  { value: "wine red", swatch: "#8A1429" },
  { value: "ivory", swatch: "#F0E5D3" },
  { value: "blush pink", swatch: "#EE9AA6" },
  { value: "lilac", swatch: "#AE8FDB" },
  { value: "mustard", swatch: "#CC962E" },
  { value: "navy", swatch: "#2A3F70" },
  { value: "brown", swatch: "#5A382A" },
  {
    value: "mixed colours",
    swatch: "conic-gradient(#8A1429 0 25%, #CC962E 0 50%, #2A3F70 0 75%, #EE9AA6 0)",
  },
];

/**
 * Who it's for. On a piece page it is the "Who's it for?" choice (the same
 * words, capitalised: FOR_WHO_CHOICES); on "Something else" it is added to
 * "Your idea".
 */
export const FOR_WHO: readonly CustomOrderOption[] = [
  { value: "myself" },
  { value: "a gift" },
  { value: "a new baby" },
  { value: "my home" },
];

export const FOR_WHO_CHOICES = ["Myself", "A gift", "A new baby", "My home"] as const;
export type ForWhoChoice = (typeof FOR_WHO_CHOICES)[number];

/** "a gift" → "A gift" (the piece page's choice). */
export function forWhoChoice(value: string): ForWhoChoice | "" {
  return FOR_WHO_CHOICES.find((c) => c.toLowerCase() === value.toLowerCase()) ?? "";
}

/** When they need it, and the piece page's matching "When" choice. */
export const NEED_IT: readonly (CustomOrderOption & { when: WhenOption })[] = [
  { value: "any time", when: "No rush" },
  { value: "in a month", when: "In a month" },
  { value: "sooner", when: "Sooner" },
];

export const TAG_DEFAULTS = {
  colour: "wine red",
  who: "myself",
  time: "any time",
} as const;
