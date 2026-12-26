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
  const { html, text } = renderShell({
    siteUrl,
    preheader: "Your price and secure payment link.",
    eyebrow: `Custom order ${customOrderRef(row.id)}`,
    heading: "Your piece is ready to order.",
    paragraphs: [`Hi ${row.customer_name},`, "Here is what we agreed. We start making it once you've paid.", ...quoteLines(row)],
    button: { label: "Review and pay", url: payUrl(siteUrl, row.pay_token ?? "") },
    note: `This link works until ${linkDate(row.link_expires_at)}.`,
    fallbackLink: true,
    closing: "Something not right? Reply to this email before you pay and we'll change it.",
  });
  return { subject: `Your Cozi custom order: price and payment link (${customOrderRef(row.id)})`, html, text };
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
