// Shared by the /api/admin/custom-orders routes. Server only.

import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { isAdminEmail } from "@/lib/auth/isAdmin";
import { siteUrlFrom } from "@/lib/subscribe/service";
import { createClient } from "@/lib/supabase/server";
import { emailPayLink, payUrl } from "./link-email";
import { hasOpenLink, type CustomOrderRow } from "./orders";

/** A 401 response, or null for an admin. Call before touching the database. */
export async function refuseNonAdmin(): Promise<NextResponse | null> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  return isAdminEmail(user?.email) ? null : NextResponse.json({ error: "Unauthorized" }, { status: 401 });
}

export async function loadCustomOrder(db: SupabaseClient, id: string): Promise<CustomOrderRow | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data, error } = await db.from("custom_orders").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(`custom_orders lookup failed: ${error.message}`);
  return data as CustomOrderRow | null;
}

/** What the admin form gets back after every change. */
export interface CustomOrderReply {
  order: CustomOrderRow;
  payUrl: string | null;
  /** Only when an email was asked for. */
  emailed?: boolean;
}

export async function reply(db: SupabaseClient, request: Request, order: CustomOrderRow, sendTheEmail: boolean): Promise<NextResponse> {
  const site = siteUrlFrom(request);
  const sent = sendTheEmail ? await emailPayLink(db, order, site) : null;
  const row = sent?.row ?? order;
  const body: CustomOrderReply = {
    order: row,
    payUrl: row.pay_token && hasOpenLink(row) ? payUrl(site, row.pay_token) : null,
    ...(sent ? { emailed: sent.sent } : {}),
  };
  return NextResponse.json(body);
}

export function failed(err: unknown): NextResponse {
  console.error("custom orders admin route error:", err);
  return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
}
