import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requestLines } from "@/lib/custom-order/messages";
import { customOrderRef, parseRequestPayload, requestToRow } from "@/lib/custom-order/orders";
import { parseRecipients, sendCustomOrderRequestEmail } from "@/lib/email";
import { createRateLimiter } from "@/lib/rate-limit";
import { siteUrlFrom } from "@/lib/subscribe/service";
import { createAdminClient } from "@/lib/supabase/admin";

// Custom order requests, from every request form. Public: guests can ask for a
// custom piece. The request is saved first (Admin → Custom orders), then the
// shop is emailed. If saving fails the email still goes, so nothing is lost;
// the customer only sees an error when neither worked.

// Filling the owner's inbox is the realistic abuse here, so one visitor can
// send at most 5 requests per 10 minutes (best-effort; see lib/rate-limit).
const customOrderRateLimit = createRateLimiter(5, 10 * 60 * 1000);

async function save(row: Record<string, unknown>): Promise<boolean> {
  try {
    const db = createAdminClient() as unknown as SupabaseClient;
    const { error } = await db.from("custom_orders").insert(row);
    if (!error) return true;
    console.error("Custom order request not saved:", error.message);
  } catch (err) {
    console.error("Custom order request not saved:", err);
  }
  return false;
}

export async function POST(request: Request) {
  const parsed = parseRequestPayload(await request.json().catch(() => null));
  if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const payload = parsed.value;

  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (customOrderRateLimit.isLimited(ip)) {
    return NextResponse.json({ error: "Too many requests, please try again later" }, { status: 429 });
  }

  const id = randomUUID();
  const reference = customOrderRef(id);
  const saved = await save({ id, ...requestToRow(payload) });

  // Same recipients as the new-order alert (see the Stripe webhook).
  const email = await sendCustomOrderRequestEmail({
    to: parseRecipients(process.env.ORDER_NOTIFICATION_EMAILS ?? process.env.ADMIN_EMAIL),
    name: payload.name,
    email: payload.email,
    whatsapp: payload.whatsapp,
    reference,
    lines: requestLines(payload),
    adminUrl: saved ? `${siteUrlFrom(request)}/admin/custom-orders/${id}` : null,
    receivedAt: new Date(),
  });

  if (!saved && !email.sent) {
    return NextResponse.json({ error: "We couldn't send your request. Please try again." }, { status: 500 });
  }
  return NextResponse.json({ ok: true, reference });
}
