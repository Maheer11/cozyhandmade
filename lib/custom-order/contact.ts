// "Your details" on every custom order request form, and what the forms send.
// Used in the browser (messages under the fields) and again on the server.

import { normaliseCountry } from "./country";
import { normalisePhone } from "./phone";

export interface RequestContact {
  name: string;
  email: string;
  whatsapp: string;
  /** A COUNTRY_OPTIONS value. "Other" uses otherCountry. */
  country: string;
  otherCountry: string;
}

export const EMPTY_CONTACT: RequestContact = { name: "", email: "", whatsapp: "", country: "IE", otherCountry: "" };

/** Body of POST /api/custom-order-request. */
export interface CustomRequestPayload {
  name: string;
  email: string;
  whatsapp: string;
  country: string;
  pieceSlug: string;
  pieceName: string;
  size: string;
  colours: string;
  neededBy: string;
  forWhom: string;
  notes: string;
}

export const REQUEST_LIMITS: Record<keyof CustomRequestPayload, number> = {
  name: 100, email: 200, whatsapp: 40, country: 60, pieceSlug: 60, pieceName: 100,
  size: 100, colours: 200, neededBy: 60, forWhom: 60, notes: 3000,
};

export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const PHONE_HELP = "Check the number, with its country code, e.g. +353 87 000 0000.";

export type ContactErrors = Partial<Record<keyof RequestContact, string>>;

export function deliveryCountry(c: Pick<RequestContact, "country" | "otherCountry">): string {
  return normaliseCountry(c.country === "Other" ? c.otherCountry : c.country);
}

export function validateContact(c: RequestContact): ContactErrors {
  const errors: ContactErrors = {};
  const country = deliveryCountry(c);
  if (!c.name.trim()) errors.name = "Tell us your name.";
  else if (c.name.trim().length > REQUEST_LIMITS.name) errors.name = "Please use a shorter name.";
  if (!c.email.trim()) errors.email = "Enter your email, so we can send your price.";
  else if (!EMAIL_PATTERN.test(c.email.trim()) || c.email.trim().length > REQUEST_LIMITS.email) errors.email = "Enter a valid email address.";
  if (c.whatsapp.trim() && !normalisePhone(c.whatsapp, country)) errors.whatsapp = PHONE_HELP;
  if (!country || country === "Other") {
    if (c.country === "Other") errors.otherCountry = "Tell us which country.";
    else errors.country = "Choose a country.";
  }
  return errors;
}

export type SendResult = { ok: true; reference: string } | { ok: false; error: string };

/** Sends a request from any of the forms. Never throws. */
export async function sendRequest(payload: CustomRequestPayload): Promise<SendResult> {
  const failed = "We couldn't send your request. Please try again.";
  try {
    const res = await fetch("/api/custom-order-request", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = (await res.json().catch(() => null)) as { reference?: string; error?: string } | null;
    if (res.ok && data?.reference) return { ok: true, reference: data.reference };
    return { ok: false, error: res.status < 500 && data?.error ? data.error : failed };
  } catch {
    return { ok: false, error: failed };
  }
}
