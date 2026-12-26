// What a customer has typed in a custom order, kept in sessionStorage so going
// back a step, reloading, or leaving and returning in the same tab keeps it.
// sessionStorage is cleared when the tab closes. Every access is in try/catch
// (private mode and full storage throw).

import type { ShipInfo } from "@/lib/checkout/address";
import type { WhenOption } from "@/config/custom-pieces";
import { EMPTY_CONTACT, type RequestContact } from "@/lib/custom-order/contact";

export interface CustomOrderDraft {
  size: string;
  colours: string;
  when: WhenOption;
  /** "Anything we should know?" for a piece; "Your idea" for Something else. */
  note: string;
  /** "Your details" step. */
  contact: RequestContact;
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
    size: "", colours: "", when: "No rush", note: "", contact: { ...EMPTY_CONTACT },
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
      return { ...base, ...saved, ship: { ...base.ship, ...(saved.ship ?? {}) }, contact: { ...base.contact, ...(saved.contact ?? {}) } };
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

export function savePreferredColours(colours: string): void {
  try {
    if (colours.trim()) sessionStorage.setItem(COLOURS_KEY, colours.trim().slice(0, 200));
  } catch {
    // Ignore.
  }
}
