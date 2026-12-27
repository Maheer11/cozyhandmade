import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { failed, loadCustomOrder, refuseNonAdmin, reply } from "@/lib/custom-order/admin";
import { payState } from "@/lib/custom-order/payments";
import { createAdminClient } from "@/lib/supabase/admin";

// "Email again": sends the same payment link to the customer.
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const refused = await refuseNonAdmin();
    if (refused) return refused;

    const db = createAdminClient() as unknown as SupabaseClient;
    const row = await loadCustomOrder(db, (await params).id);
    if (!row) return NextResponse.json({ error: "Custom order not found" }, { status: 404 });
    const state = payState(row);
    if (state === "expired") return NextResponse.json({ error: "This link has expired. Extend it first." }, { status: 409 });
    if (state !== "open") return NextResponse.json({ error: "There's no open payment link to send." }, { status: 409 });
    if (!row.customer_email) return NextResponse.json({ error: "Add the customer's email first." }, { status: 400 });
    return await reply(db, request, row, true);
  } catch (err) {
    return failed(err);
  }
}
