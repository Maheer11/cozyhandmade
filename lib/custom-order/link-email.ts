// The email that carries a payment link. Server only.

import type { SupabaseClient } from "@supabase/supabase-js";
import { BUSINESS, sendEmail, type SendResult } from "@/lib/email";
import { renderShell } from "@/lib/subscribe/emails";
import { linkDate, quoteLines } from "./messages";
import { customOrderRef, type CustomOrderRow } from "./orders";

export function payUrl(siteUrl: string, token: string): string {
  return `${siteUrl}/pay/${token}`;
}

export function payLinkEmail(row: CustomOrderRow, siteUrl: string): { subject: string; html: string; text: string } {
  const rest = row.status === "half_paid";
  const { html, text } = renderShell({
    siteUrl,
    preheader: rest ? "One last payment and it's yours." : "Your price and secure payment link.",
    eyebrow: `Custom order ${customOrderRef(row.id)}`,
    heading: rest ? "Your piece is finished." : "Your piece is ready to order.",
    paragraphs: [`Hi ${row.customer_name},`, rest ? (row.delivery_method === "pickup" ? "Pay what is left, then we'll arrange pickup in Dublin." : "It's ready to ship. Pay what is left and we'll send it.") : "Here is what we agreed. We start making it once you've paid.", ...quoteLines(row)],
    button: { label: rest ? "Pay the rest" : "Review and pay", url: payUrl(siteUrl, row.pay_token ?? "") },
    note: `This link works until ${linkDate(row.link_expires_at)}.`,
    fallbackLink: true,
    closing: rest ? "Need to change something? Reply to this email before you pay." : "Something not right? Reply to this email before you pay and we'll change it.",
  });
  const subject = rest ? "Your Cozi piece is finished: pay the rest" : "Your Cozi custom order: price and payment link";
  return { subject: `${subject} (${customOrderRef(row.id)})`, html, text };
}

/** Emails the link and records when. Never throws. */
export async function emailPayLink(db: SupabaseClient, row: CustomOrderRow, siteUrl: string): Promise<SendResult & { row: CustomOrderRow }> {
  if (!row.customer_email || !row.pay_token) return { sent: false, error: "No email address on this order", row };
  const result = await sendEmail({ to: row.customer_email, ...payLinkEmail(row, siteUrl), replyTo: BUSINESS.contactEmail });
  if (!result.sent) return { ...result, row };
  const link_emailed_at = new Date().toISOString();
  const { error } = await db.from("custom_orders").update({ link_emailed_at }).eq("id", row.id);
  if (error) console.error("Payment link emailed, but the time wasn't saved:", error.message);
  return { ...result, row: { ...row, link_emailed_at } };
}
