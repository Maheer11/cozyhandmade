import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { TERMS_MISSING_MESSAGE, customOrderTermsMissing } from "@/config/custom-order-terms";
import { failed, loadCustomOrder, refuseNonAdmin, reply } from "@/lib/custom-order/admin";
import { parseQuote } from "@/lib/custom-order/orders";
import { cancelCustomOrder, extendLink, requestRest, saveQuote, type ChangeResult } from "@/lib/custom-order/payments";
import { getStripe } from "@/lib/stripe/server";
import { createAdminClient } from "@/lib/supabase/admin";

// { action: "quote", …fields, sendEmail } creates the link or changes what was
// agreed; { action: "rest" } asks for the second half;
// { action: "extend" } and { action: "cancel" } do what they say.
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const refused = await refuseNonAdmin();
    if (refused) return refused;

    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    const action = body?.action;
    if (action !== "quote" && action !== "rest" && action !== "extend" && action !== "cancel") {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    }
    if (action !== "cancel" && customOrderTermsMissing()) return NextResponse.json({ error: TERMS_MISSING_MESSAGE }, { status: 409 });

    const db = createAdminClient() as unknown as SupabaseClient;
    const row = await loadCustomOrder(db, (await params).id);
    if (!row) return NextResponse.json({ error: "Custom order not found" }, { status: 404 });

    let result: ChangeResult;
    if (action === "quote") {
      const quote = parseQuote(body);
      if ("error" in quote) return NextResponse.json({ error: quote.error }, { status: 400 });
      result = await saveQuote(db, getStripe, row, quote.value);
    } else {
      result = action === "rest" ? await requestRest(db, row) : action === "extend" ? await extendLink(db, row) : await cancelCustomOrder(db, getStripe, row);
    }
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
    return await reply(db, request, result.row, (action === "quote" || action === "rest") && body?.sendEmail === true);
  } catch (err) {
    return failed(err);
  }
}
