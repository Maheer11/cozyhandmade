// Custom orders (table custom_orders, migrations 024 and 026): the row, and the pure
// rules shared by the admin screens, the payment page and the API routes.

import { orderAmounts, toCents, type OrderAmounts } from "@/lib/checkout/amounts";
import { EMAIL_PATTERN, PHONE_HELP, REQUEST_LIMITS, type CustomRequestPayload } from "./contact";
import { normaliseCountry } from "./country";
import { normalisePhone } from "./phone";

export type CustomOrderStatus = "requested" | "link_sent" | "half_paid" | "paid" | "cancelled";
export type CustomDelivery = "post" | "pickup";

export interface CustomOrderRow {
  id: string;
  status: CustomOrderStatus;
  customer_name: string;
  customer_email: string | null;
  customer_whatsapp: string | null;
  delivery_country: string | null;
  piece_slug: string | null;
  piece_name: string;
  size: string | null;
  colours: string | null;
  needed_by: string | null;
  for_whom: string | null;
  notes: string | null;
  description: string | null;
  item_price: number | null;
  delivery_price: number | null;
  delivery_method: CustomDelivery | null;
  making_time: string | null;
  pay_token: string | null;
  link_expires_at: string | null;
  price_version: number;
  payment_intent_id: string | null;
  order_id: string | null;
  link_emailed_at: string | null;
  /** The owner lets this customer pay half now and the rest later. */
  allow_split: boolean;
  /** Set once the first half is paid. */
  deposit_amount: number | null;
  deposit_intent_id: string | null;
  deposit_paid_at: string | null;
  /** When the owner said it's ready and asked for the rest. */
  balance_requested_at: string | null;
  created_at: string;
  updated_at: string;
}

/** How long a payment link works (owner's decision, 2026-12-26). */
export const LINK_DAYS = 7;
export const MAKING_TIMES = ["1 to 2 weeks", "3 to 4 weeks", "5 to 6 weeks"] as const;
/** Parcel weights offered to the owner; the price comes from calculateShipping. */
export const PARCEL_WEIGHTS = [
  { grams: 1000, label: "1 kg" },
  { grams: 2000, label: "2 kg" },
  { grams: 5000, label: "5 kg" },
  { grams: 10000, label: "10 kg" },
  { grams: 15000, label: "15 kg" },
  { grams: 20000, label: "20 kg" },
] as const;

export function linkExpiry(now: Date = new Date()): string {
  return new Date(now.getTime() + LINK_DAYS * 24 * 60 * 60 * 1000).toISOString();
}

export function isLinkExpired(row: Pick<CustomOrderRow, "link_expires_at">, now: Date = new Date()): boolean {
  return !row.link_expires_at || new Date(row.link_expires_at).getTime() <= now.getTime();
}

/** There is something to pay on the link now (it may still have expired). */
export function hasOpenLink(row: Pick<CustomOrderRow, "status" | "balance_requested_at">): boolean {
  return row.status === "link_sent" || (row.status === "half_paid" && !!row.balance_requested_at);
}

/** Same short reference the order emails use, and the paid order keeps this id. */
export function customOrderRef(id: string): string {
  return id.slice(0, 8).toUpperCase();
}

/** The total, always from the saved row. Null until a price has been set. */
export function customOrderAmounts(row: Pick<CustomOrderRow, "item_price" | "delivery_price">): OrderAmounts | null {
  if (row.item_price == null || row.delivery_price == null) return null;
  return orderAmounts(Number(row.item_price), Number(row.delivery_price));
}

/** Which payment this is: everything, the first half, or the rest. */
export type PaymentPart = "full" | "half" | "rest";

/**
 * Half the piece price, then the rest with delivery. An odd cent goes on the
 * first half. Must match record_custom_order_payment() in migration 026.
 */
export function splitAmounts(itemPrice: number, deliveryPrice: number): { half: OrderAmounts; rest: OrderAmounts } {
  const itemCents = toCents(itemPrice);
  const halfCents = Math.round(itemCents / 2);
  return { half: orderAmounts(halfCents / 100, 0), rest: orderAmounts((itemCents - halfCents) / 100, deliveryPrice) };
}

/** What one payment charges, always from the saved row. Null if it isn't on offer. */
export function amountsFor(row: CustomOrderRow, part: PaymentPart): OrderAmounts | null {
  if (row.item_price == null || row.delivery_price == null) return null;
  if (part === "full") return customOrderAmounts(row);
  if (part === "half") return row.allow_split ? splitAmounts(Number(row.item_price), Number(row.delivery_price)).half : null;
  if (row.deposit_amount == null) return null;
  return orderAmounts((toCents(Number(row.item_price)) - toCents(Number(row.deposit_amount))) / 100, Number(row.delivery_price));
}

/** The words the owner starts from: "Chunky throw, Medium, wine red". */
export function defaultDescription(row: Pick<CustomOrderRow, "piece_slug" | "piece_name" | "size" | "colours" | "notes">): string {
  const idea = row.piece_name === "Something else" && row.notes ? row.notes.replace(/\s+/g, " ").trim() : row.piece_name;
  return [idea, row.size, row.colours].filter(Boolean).join(", ").slice(0, 500);
}

/* ── The customer's request ──────────────────────────────────────────────── */

export function parseRequestPayload(raw: unknown): { value: CustomRequestPayload } | { error: string } {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return { error: "Invalid request" };
  const body = raw as Record<string, unknown>;
  const value = {} as CustomRequestPayload;
  for (const key of Object.keys(REQUEST_LIMITS) as (keyof CustomRequestPayload)[]) {
    const v = body[key] ?? "";
    if (typeof v !== "string") return { error: "Invalid request" };
    value[key] = v.trim();
    if (value[key].length > REQUEST_LIMITS[key]) return { error: "One of the fields is too long" };
  }
  if (!value.name) return { error: "Tell us your name." };
  if (!EMAIL_PATTERN.test(value.email)) return { error: "Enter a valid email address." };
  if (!value.pieceName) return { error: "Tell us what you'd like us to make." };
  value.country = normaliseCountry(value.country);
  if (!value.country || value.country === "Other") return { error: "Tell us which country." };
  if (value.whatsapp) {
    const phone = normalisePhone(value.whatsapp, value.country);
    if (!phone) return { error: PHONE_HELP };
    value.whatsapp = phone;
  }
  return { value };
}

export function requestToRow(p: CustomRequestPayload) {
  return {
    customer_name: p.name,
    customer_email: p.email,
    customer_whatsapp: p.whatsapp || null,
    delivery_country: p.country,
    piece_slug: p.pieceSlug || null,
    piece_name: p.pieceName,
    size: p.size || null,
    colours: p.colours || null,
    needed_by: p.neededBy || null,
    for_whom: p.forWhom || null,
    notes: p.notes || null,
  };
}

/* ── What the owner agrees ───────────────────────────────────────────────── */

/** "85", "85.50", "85,50", "€85" → 85 / 85.5. Null if it isn't a price. */
export function parseEuro(raw: unknown): number | null {
  const text = String(raw ?? "").replace(/[€\s]/g, "").replace(",", ".");
  if (!/^\d{1,5}(\.\d{1,2})?$/.test(text)) return null;
  return Number(text);
}

export interface QuoteFields {
  customer_name: string;
  customer_email: string | null;
  customer_whatsapp: string | null;
  delivery_country: string;
  description: string;
  item_price: number;
  delivery_price: number;
  delivery_method: CustomDelivery;
  making_time: string;
  allow_split: boolean;
}

export function parseQuote(raw: unknown): { value: QuoteFields } | { error: string } {
  const b = (raw ?? {}) as Record<string, unknown>;
  const text = (key: string) => (typeof b[key] === "string" ? (b[key] as string).trim() : "");

  const customer_name = text("name");
  if (!customer_name || customer_name.length > 100) return { error: "Add the customer's name." };
  const email = text("email");
  if (email && (!EMAIL_PATTERN.test(email) || email.length > 200)) return { error: "Check the customer's email address." };

  const delivery_method = b.deliveryMethod === "pickup" ? "pickup" : b.deliveryMethod === "post" ? "post" : null;
  if (!delivery_method) return { error: "Choose post or pickup." };
  const delivery_country = delivery_method === "pickup" ? "IE" : normaliseCountry(text("country"));
  if (!delivery_country || delivery_country === "Other" || delivery_country.length > 60) return { error: "Choose the delivery country." };

  const whatsapp = text("whatsapp");
  const customer_whatsapp = whatsapp ? normalisePhone(whatsapp, delivery_country) : null;
  if (whatsapp && !customer_whatsapp) return { error: "Check the WhatsApp number, with its country code, e.g. +353 87 000 0000." };

  const description = text("description");
  if (!description) return { error: "Describe the piece." };
  if (description.length > 500) return { error: "Keep the description under 500 characters." };
  const item_price = parseEuro(b.itemPrice);
  if (item_price == null || item_price < 1) return { error: "Enter a price, e.g. 85 or 85.50." };
  const delivery_price = delivery_method === "pickup" ? 0 : parseEuro(b.deliveryPrice);
  if (delivery_price == null) return { error: "Choose a parcel weight or type the delivery price." };
  const making_time = text("makingTime");
  if (!making_time) return { error: "Choose how long it will take to make." };
  if (making_time.length > 100) return { error: "Keep the making time under 100 characters." };

  return {
    value: {
      customer_name, customer_email: email || null, customer_whatsapp, delivery_country,
      description, item_price, delivery_price, delivery_method, making_time,
      allow_split: b.allowSplit === true,
    },
  };
}

/** The parts the customer agrees to when paying. Changing any of them makes an open payment out of date. */
export function termsChanged(row: CustomOrderRow, q: QuoteFields): boolean {
  return (
    Number(row.item_price) !== q.item_price ||
    Number(row.delivery_price) !== q.delivery_price ||
    row.delivery_method !== q.delivery_method ||
    row.delivery_country !== q.delivery_country ||
    row.description !== q.description ||
    row.making_time !== q.making_time ||
    row.allow_split !== q.allow_split
  );
}
