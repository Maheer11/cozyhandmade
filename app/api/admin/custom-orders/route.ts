import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { TERMS_MISSING_MESSAGE, customOrderTermsMissing } from "@/config/custom-order-terms";
import { failed, refuseNonAdmin, reply } from "@/lib/custom-order/admin";
import { linkExpiry, parseQuote, type CustomOrderRow } from "@/lib/custom-order/orders";
import { newPayToken } from "@/lib/custom-order/payments";
import { createAdminClient } from "@/lib/supabase/admin";

// "New payment link": an order that started on WhatsApp, so there's no request
// to answer. Creates the order and its link in one go.
export async function POST(request: Request) {
  try {
    const refused = await refuseNonAdmin();
    if (refused) return refused;
    if (customOrderTermsMissing()) return NextResponse.json({ error: TERMS_MISSING_MESSAGE }, { status: 409 });

    const body = await request.json().catch(() => null);
    const quote = parseQuote(body);
    if ("error" in quote) return NextResponse.json({ error: quote.error }, { status: 400 });

    const db = createAdminClient() as unknown as SupabaseClient;
    const { data, error } = await db
      .from("custom_orders")
      .insert({
        ...quote.value,
        piece_name: quote.value.description.slice(0, 100).trim(),
        status: "link_sent",
        pay_token: newPayToken(),
        link_expires_at: linkExpiry(),
      })
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return await reply(db, request, data as CustomOrderRow, body?.sendEmail === true);
  } catch (err) {
    return failed(err);
  }
}
