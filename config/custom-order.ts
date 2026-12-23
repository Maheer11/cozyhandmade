// Phone/tablet homepage custom order tag (docs/DESIGN.md §5). Edit this file to
// change what customers can pick; the component reads everything from here.
//
// The four rows read as one sentence:
//   "I'd like a [throw] in [wine red] for [myself], and I need it [any time]."
//
// Each option has:
//   value   what the customer sees in the list, and what is sent to the shop
//   phrase  (optional) how it reads inside the sentence. Defaults to `value`.
//           The piece row needs it for the article: "a throw", but
//           "something else" (never "a something else").
//   swatch  (colour row only) the dot's colour: any CSS colour or gradient.
//
// `default` must be one of the row's values (tests/unit/custom-order-message
// checks this).

export type CustomOrderRowKey = "piece" | "colour" | "who" | "time";

export interface CustomOrderOption {
  value: string;
  phrase?: string;
  swatch?: string;
}

export interface CustomOrderRow {
  key: CustomOrderRowKey;
  /** The words before the selector, e.g. "I'd like a". */
  label: string;
  options: readonly CustomOrderOption[];
  default: string;
}

/** The piece value that swaps "Anything else?" for a required description. */
export const SOMETHING_ELSE = "something else";

export const customOrderRows = [
  {
    key: "piece",
    label: "I'd like a",
    options: [
      { value: "throw", phrase: "a throw" },
      { value: "baby blanket", phrase: "a baby blanket" },
      { value: "bag", phrase: "a bag" },
      { value: "Moses basket", phrase: "a Moses basket" },
      { value: SOMETHING_ELSE, phrase: "something else" },
    ],
    default: "throw",
  },
  {
    key: "colour",
    label: "in",
    options: [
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
    ],
    default: "wine red",
  },
  {
    key: "who",
    label: "for",
    options: [
      { value: "myself" },
      { value: "a gift" },
      { value: "a new baby" },
      { value: "my home" },
    ],
    default: "myself",
  },
  {
    key: "time",
    label: "and I need it",
    options: [{ value: "any time" }, { value: "in a month" }, { value: "sooner" }],
    default: "any time",
  },
] as const satisfies readonly CustomOrderRow[];

export type CustomOrderChoices = Record<CustomOrderRowKey, string>;

export const defaultChoices: CustomOrderChoices = Object.fromEntries(
  customOrderRows.map((row) => [row.key, row.default]),
) as CustomOrderChoices;

/** Lengths the form allows, inside the API's limits
 *  (app/api/custom-order-request: name 100, contact 200, category 100,
 *  description 3000). The note is capped so sentence + note always fit. */
export const CUSTOM_ORDER_LIMITS = {
  name: 100,
  contact: 200,
  category: 100,
  description: 3000,
  note: 2000,
} as const;
