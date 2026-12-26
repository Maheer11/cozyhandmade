// What a customer has typed in a custom order, kept in sessionStorage so going
// back a step, reloading, or leaving and returning in the same tab keeps it.
// sessionStorage is cleared when the tab closes. Every access is in try/catch
// (private mode and full storage throw).

import type { ShipInfo } from "@/lib/checkout/address";
import type { WhenOption } from "@/config/custom-pieces";
import type { ForWhoChoice } from "@/config/custom-order";

export interface CustomOrderDraft {
  size: string;
  colours: string;
  when: WhenOption;
  /** Pieces only: who it's for (optional), from the homepage tag or the page. */
  forWhom: ForWhoChoice | "";
  /** "Anything we should know?" for a piece; "Your idea" for Something else. */
  note: string;
  /** Something else only. */
  name: string;
  email: string;
  /** Delivery step (pieces only): the checkout's own fields. */
  ship: ShipInfo;
  deliveryMethod: "courier" | "pickup";
}

export const EMPTY_SHIP: ShipInfo = {
  firstName: "", lastName: "", email: "", phone: "",
  address: "", city: "", postcode: "", country: "IE", state: "",
};

export function emptyDraft(): CustomOrderDraft {
  return {
    size: "", colours: "", when: "No rush", forWhom: "", note: "", name: "", email: "",
    ship: { ...EMPTY_SHIP }, deliveryMethod: "courier",
  };
}

const KEY_PREFIX = "cozi_custom_order_v1:";
/** Colours typed on the desktop homepage card, offered to the next piece. */
const COLOURS_KEY = "cozi_custom_colours_v1";

export function loadDraft(slug: string): CustomOrderDraft {
  const base = emptyDraft();
  try {
    const raw = sessionStorage.getItem(KEY_PREFIX + slug);
    if (raw) {
      const saved = JSON.parse(raw) as Partial<CustomOrderDraft>;
      return { ...base, ...saved, ship: { ...base.ship, ...(saved.ship ?? {}) } };
    }
    const colours = sessionStorage.getItem(COLOURS_KEY);
    if (colours) base.colours = colours.slice(0, 200);
  } catch {
    // No storage: start empty.
  }
  return base;
}

export function saveDraft(slug: string, draft: CustomOrderDraft): void {
  try {
    sessionStorage.setItem(KEY_PREFIX + slug, JSON.stringify(draft));
  } catch {
    // Storage full or blocked: the form still works, it just isn't kept.
  }
}

export function clearDraft(slug: string): void {
  try {
    sessionStorage.removeItem(KEY_PREFIX + slug);
    sessionStorage.removeItem(COLOURS_KEY);
  } catch {
    // Nothing to clear.
  }
}

/**
 * The homepage tag's choices, written into that piece's draft just before
 * its page opens, so the customer carries on where they left off. The tag's
 * colour and timing replace what was there. Who it's for: a piece has its own
 * choice; "Something else" has no such field, so a line is added to "Your
 * idea" (once), which is what gets sent.
 */
export function prefillDraft(
  slug: string,
  choices: { colours: string; when: WhenOption; forWhom: ForWhoChoice | "" },
  somethingElse: boolean,
): void {
  const draft = loadDraft(slug);
  let { note, forWhom } = draft;
  if (somethingElse) {
    const forLine = choices.forWhom ? `It's for ${choices.forWhom.toLowerCase()}.` : "";
    if (forLine && !note.includes(forLine)) note = [forLine, note].filter(Boolean).join(" ").slice(0, 2000);
  } else {
    forWhom = choices.forWhom;
  }
  saveDraft(slug, { ...draft, colours: choices.colours.slice(0, 200), when: choices.when, forWhom, note });
}

export function savePreferredColours(colours: string): void {
  try {
    if (colours.trim()) sessionStorage.setItem(COLOURS_KEY, colours.trim().slice(0, 200));
  } catch {
    // Ignore.
  }
}
