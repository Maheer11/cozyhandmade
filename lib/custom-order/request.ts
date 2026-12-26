// The phone tag's custom order request: what the customer typed on the
// homepage, carried to /custom-order/request in sessionStorage (kept if they
// go back to edit, cleared when the tab closes). Every storage access is in
// try/catch (private mode and full storage throw).
//
// Sending: the request page posts buildPayload() to /api/custom-order-request,
// which saves it for the shop (Admin → Custom orders) and emails them.

import {
  CUSTOM_REQUEST_LINES,
  EMPTY_LINE_TEXT,
  type CustomRequestField,
} from "@/config/custom-order";
import { deliveryCountry, type CustomRequestPayload, type RequestContact } from "./contact";

export interface CustomRequest {
  piece: string;
  colours: string;
  size: string;
  when: string;
  gift: boolean;
}

export function emptyRequest(): CustomRequest {
  return { piece: "", colours: "", size: "", when: "", gift: false };
}

const KEY = "cozi_custom_request_v1";

export function loadRequest(): CustomRequest | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    const saved = JSON.parse(raw) as Partial<CustomRequest>;
    return { ...emptyRequest(), ...saved, gift: saved.gift === true };
  } catch {
    return null;
  }
}

export function saveRequest(request: CustomRequest): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(request));
  } catch {
    // Storage blocked: the request page will ask them to start again.
  }
}

/** Once it's sent, the tag starts empty again. */
export function clearRequest(): void {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // Nothing to clear.
  }
}

/** Trim every line and cut it to its limit. */
export function cleanRequest(r: CustomRequest): CustomRequest {
  const out = { ...r };
  for (const line of CUSTOM_REQUEST_LINES) out[line.key] = r[line.key].trim().slice(0, line.max);
  return out;
}

/** The required lines that are still empty, in form order. */
export function missingLines(r: CustomRequest): CustomRequestField[] {
  return CUSTOM_REQUEST_LINES.filter((l) => l.required && !r[l.key].trim()).map((l) => l.key);
}

/** The receipt's rows: every line (with a stand-in for empty optional ones), then gift. */
export function receiptRows(r: CustomRequest): { label: string; value: string }[] {
  return [
    ...CUSTOM_REQUEST_LINES.map((l) => ({ label: l.receiptLabel, value: r[l.key].trim() || EMPTY_LINE_TEXT[l.key] })),
    { label: "Gift", value: r.gift ? "Yes" : "No" },
  ];
}

/** What POST /api/custom-order-request receives. */
export function buildPayload(r: CustomRequest, c: RequestContact, note: string): CustomRequestPayload {
  const clean = cleanRequest(r);
  return {
    name: c.name.trim(),
    email: c.email.trim(),
    whatsapp: c.whatsapp.trim(),
    country: deliveryCountry(c),
    pieceSlug: "",
    pieceName: clean.piece,
    size: clean.size,
    colours: clean.colours,
    neededBy: clean.when,
    forWhom: clean.gift ? "A gift" : "",
    notes: note.trim(),
  };
}
