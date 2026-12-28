// The words sent on WhatsApp and by email for a custom order.

import type { CustomRequestPayload } from "./contact";
import { countryLabel } from "./country";
import { amountsFor, customOrderAmounts, type CustomOrderRow } from "./orders";

export function eur(amount: number): string {
  return new Intl.NumberFormat("en-IE", { style: "currency", currency: "EUR" }).format(amount);
}

/** "Piece: …" lines, skipping anything not given. */
export function requestLines(p: CustomRequestPayload): string[] {
  return [
    ["Piece", p.pieceName],
    ["Colours", p.colours],
    ["Size", p.size],
    ["Needed", p.neededBy],
    ["For", p.forWhom],
    ["Notes", p.notes],
    ["Delivery to", countryLabel(p.country)],
  ].filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`);
}

/** What the customer sends the shop from the "sent" screen. */
export function requestWhatsAppMessage(p: CustomRequestPayload, reference: string): string {
  return ["Hi Cozi! I've just sent a custom order request.", "", `Reference: ${reference}`, ...requestLines(p), "", `Name: ${p.name}`].join("\n");
}

/** Delivery, making time and total, shared by the WhatsApp message and the email. */
export function quoteLines(row: CustomOrderRow): string[] {
  const amounts = customOrderAmounts(row);
  if (!amounts) return [];
  const rest = row.status === "half_paid" ? amountsFor(row, "rest") : null;
  if (rest) {
    return [
      `Piece: ${row.description}`,
      `Total: ${eur(amounts.totalEUR)}`,
      `Already paid: ${eur(Number(row.deposit_amount))}`,
      `Left to pay: ${eur(rest.totalEUR)}${rest.shippingEUR > 0 ? ` (includes ${eur(rest.shippingEUR)} delivery)` : ""}`,
    ];
  }
  const half = amountsFor(row, "half");
  return [
    `Piece: ${row.description}`,
    `Price: ${eur(amounts.subtotalEUR)}`,
    row.delivery_method === "pickup" ? "Delivery: free pickup in Dublin" : `Delivery to ${countryLabel(row.delivery_country)}: ${eur(amounts.shippingEUR)}`,
    `Total: ${eur(amounts.totalEUR)}`,
    `Making time: ${row.making_time}`,
    ...(half ? [`Pay in full, or ${eur(half.totalEUR)} now and ${eur((amounts.totalCents - half.totalCents) / 100)} when it's ready.`] : []),
  ];
}

export function linkDate(iso: string | null): string {
  if (!iso) return "";
  return new Date(iso).toLocaleDateString("en-IE", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Dublin" });
}

/** What the owner sends the customer. */
export function payLinkWhatsAppMessage(row: CustomOrderRow, url: string): string {
  const first = row.customer_name.trim().split(/\s+/)[0];
  const intro = row.status === "half_paid" ? `Your Cozi piece is finished and ready ${row.delivery_method === "pickup" ? "for pickup" : "to ship"}.` : "Your Cozi piece is ready to order.";
  return [`Hi ${first}! ${intro}`, "", ...quoteLines(row), "", `Pay securely here: ${url}`, `The link works until ${linkDate(row.link_expires_at)}.`].join("\n");
}

/** Opens the customer's own chat, or the contact picker when there's no number. */
export function customerWhatsAppUrl(phone: string | null, message: string): string {
  return `https://wa.me/${phone ? phone.replace(/\D/g, "") : ""}?text=${encodeURIComponent(message)}`;
}
