// The "Have it made for you" tag at the top of the phone and tablet homepage
// (owner's decision, 2026-12-26). The customer TYPES every line (nothing to
// pick from a list), except "Is it a gift?", which is Yes / No. Edit this file
// to change the words, the examples or the limits; components/home/CustomOrderTag
// and the request page (/custom-order/request) read everything from here.
//
// The lines read as one sentence:
//   "I'd like a [chunky throw] in [wine red and ivory], sized [single bed],
//    needed by [any time]."   Is it a gift? [Yes] [No]

export type CustomRequestField = "piece" | "colours" | "size" | "when";

export interface CustomRequestLine {
  key: CustomRequestField;
  /** Words before the box, e.g. "I'd like a". Also its label for screen readers. */
  label: string;
  /** How the line is named on the receipt. */
  receiptLabel: string;
  placeholder: string;
  required: boolean;
  max: number;
}

export const CUSTOM_REQUEST_LINES: readonly CustomRequestLine[] = [
  { key: "piece", label: "I'd like a", receiptLabel: "Piece", placeholder: "chunky throw", required: true, max: 80 },
  { key: "colours", label: "in", receiptLabel: "Colours", placeholder: "wine red and ivory", required: true, max: 200 },
  { key: "size", label: "sized", receiptLabel: "Size", placeholder: "single bed, or 130 × 170 cm", required: false, max: 100 },
  { key: "when", label: "needed by", receiptLabel: "Needed by", placeholder: "any time", required: false, max: 60 },
];

/** Shown on the receipt when an optional line is left empty. */
export const EMPTY_LINE_TEXT: Record<CustomRequestField, string> = {
  piece: "",
  colours: "",
  size: "We'll suggest one",
  when: "Any time",
};

/** "Anything else?" on the request page. */
export const CUSTOM_REQUEST_NOTE_MAX = 1000;
