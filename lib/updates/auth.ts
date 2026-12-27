// Server-side admin check for the /api/admin/updates routes. The admin UI
// hides these actions from everyone else, but that is not the protection:
// every route calls this first.

import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isAdminEmail } from "@/lib/auth/isAdmin";
import { UpdatesUnavailable } from "./service";

/** The signed-in admin's email, or null for anyone else. */
export async function adminEmail(): Promise<string | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user?.email && isAdminEmail(user.email) ? user.email : null;
}

/**
 * Where "Send test" goes, or null if this admin may not send tests.
 * Only the account named in UPDATES_TEST_EMAIL (the owner's admin email) can
 * send tests, and only to itself: other admins in ADMIN_EMAILS can still write
 * updates and send to all subscribers, but never see or use "Send test".
 * Unset → nobody can send tests.
 */
export function testRecipient(admin: string | null): string | null {
  const allowed = process.env.UPDATES_TEST_EMAIL?.trim().toLowerCase();
  if (!allowed || !admin) return null;
  return admin.trim().toLowerCase() === allowed ? admin.trim().toLowerCase() : null;
}

export function unauthorized(): NextResponse {
  return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
}

/** Turns an unexpected error into a JSON 500/503 without leaking details. */
export function serverError(err: unknown): NextResponse {
  if (err instanceof UpdatesUnavailable) {
    console.error("Updates: database unavailable:", err.message);
    return NextResponse.json(
      { error: "The updates table isn't available. Has migration 019_product_updates.sql been applied?" },
      { status: 503 },
    );
  }
  console.error("Updates: unexpected error:", err);
  return NextResponse.json({ error: "Internal server error" }, { status: 500 });
}
