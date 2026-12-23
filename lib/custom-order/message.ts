// Turns the homepage custom order tag's answers into the sentence shown in
// "Your request", the WhatsApp message, and the copy emailed to the shop
// (POST /api/custom-order-request). Pure functions: no React, no browser.

import {
  CUSTOM_ORDER_LIMITS,
  SOMETHING_ELSE,
  customOrderRows,
  type CustomOrderChoices,
  type CustomOrderRowKey,
} from "@/config/custom-order";

export interface CustomOrderDetails {
  choices: CustomOrderChoices;
  name: string;
  contact: string;
  /** "Anything else?", or "What would you like us to make?" for something else. */
  note: string;
}

/** The body POST /api/custom-order-request accepts. */
export interface CustomOrderPayload {
  name: string;
  contact: string;
  category: string;
  description: string;
  budget?: string;
}

/** How an answer reads inside the sentence ("throw" → "a throw"). */
function phraseFor(key: CustomOrderRowKey, value: string): string {
  const row = customOrderRows.find((r) => r.key === key);
  const option = row?.options.find((o) => o.value === value) as { phrase?: string } | undefined;
  return option?.phrase ?? value;
}

export function isSomethingElse(choices: CustomOrderChoices): boolean {
  return choices.piece === SOMETHING_ELSE;
}

/** "I'd like a throw in wine red for myself, and I need it any time." */
export function buildRequestSentence(choices: CustomOrderChoices): string {
  return (
    `I'd like ${phraseFor("piece", choices.piece)} in ${phraseFor("colour", choices.colour)} ` +
    `for ${phraseFor("who", choices.who)}, and I need it ${phraseFor("time", choices.time)}.`
  );
}

/** The heading the customer's own words go under. */
function noteHeading(choices: CustomOrderChoices): string {
  return isSomethingElse(choices) ? "What I'd like made:" : "Anything else:";
}

function cap(text: string, max: number): string {
  return text.trim().slice(0, max);
}

/** The sentence plus the customer's note: the "description" sent to the shop. */
export function buildDescription(choices: CustomOrderChoices, note: string): string {
  const sentence = buildRequestSentence(choices);
  const trimmed = note.trim();
  if (!trimmed) return sentence;
  // Whatever room the sentence leaves, so the API's limit is never exceeded.
  const room = CUSTOM_ORDER_LIMITS.description - sentence.length - noteHeading(choices).length - 2;
  return `${sentence}\n${noteHeading(choices)}\n${cap(trimmed, Math.min(room, CUSTOM_ORDER_LIMITS.note))}`;
}

/** The text WhatsApp opens with. Same opening line as the /custom-order form. */
export function buildWhatsAppMessage(details: CustomOrderDetails): string {
  return [
    `Hi! I'd like to place a custom order ✦`,
    ``,
    buildDescription(details.choices, details.note),
    ``,
    `Name: ${cap(details.name, CUSTOM_ORDER_LIMITS.name)}`,
    `Contact: ${cap(details.contact, CUSTOM_ORDER_LIMITS.contact)}`,
  ].join("\n");
}

/** What is emailed to the shop: the piece as the category, the sentence plus
 *  the note as the description. Every field within the API's limits. */
export function buildPayload(details: CustomOrderDetails): CustomOrderPayload {
  return {
    name: cap(details.name, CUSTOM_ORDER_LIMITS.name),
    contact: cap(details.contact, CUSTOM_ORDER_LIMITS.contact),
    category: cap(details.choices.piece, CUSTOM_ORDER_LIMITS.category),
    description: buildDescription(details.choices, details.note),
  };
}

export type CustomOrderField = "name" | "contact" | "note";

/** Required fields that are empty, in the order they appear on screen. */
export function missingFields(details: CustomOrderDetails): CustomOrderField[] {
  const order: CustomOrderField[] = isSomethingElse(details.choices)
    ? ["note", "name", "contact"]
    : ["name", "contact"];
  return order.filter((field) => !details[field].trim());
}
