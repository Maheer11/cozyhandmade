import { NextResponse } from "next/server";
import { adminEmail, serverError, testRecipient, unauthorized } from "@/lib/updates/auth";
import { realUpdatesDeps, sendTest } from "@/lib/updates/service";
import { siteUrlFrom } from "@/lib/subscribe/service";

/**
 * Sends the saved update as a test to the owner's own admin email
 * (UPDATES_TEST_EMAIL). Any address in the request body is ignored, and other
 * admins are refused, so a test can never reach anyone else.
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const admin = await adminEmail();
  if (!admin) return unauthorized();
  const to = testRecipient(admin);
  if (!to) return NextResponse.json({ error: "Only the owner's admin account can send tests." }, { status: 403 });
  try {
    const { id } = await params;
    const r = await sendTest(id, to, realUpdatesDeps(siteUrlFrom(request)));
    switch (r.kind) {
      case "sent":
        return NextResponse.json({ ok: true, to: r.to });
      case "invalid_email":
        return NextResponse.json({ error: r.message }, { status: 400 });
      case "invalid":
        return NextResponse.json({ error: "Fix these first.", errors: r.errors }, { status: 422 });
      case "not_found":
        return NextResponse.json({ error: "Not found" }, { status: 404 });
      case "not_configured":
        return NextResponse.json({ error: "EMAIL_FROM isn't set on the server." }, { status: 503 });
      case "error":
        return NextResponse.json({ error: r.message }, { status: 502 });
    }
  } catch (err) {
    return serverError(err);
  }
}
