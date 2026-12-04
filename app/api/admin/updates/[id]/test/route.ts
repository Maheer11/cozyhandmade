import { NextResponse } from "next/server";
import { adminEmail, serverError, unauthorized } from "@/lib/updates/auth";
import { realUpdatesDeps, sendTest } from "@/lib/updates/service";
import { siteUrlFrom } from "@/lib/subscribe/service";

/** Sends the saved update to one address: { to }. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await adminEmail())) return unauthorized();
  try {
    const { id } = await params;
    const body = (await request.json().catch(() => ({}))) as { to?: unknown };
    const r = await sendTest(id, body.to, realUpdatesDeps(siteUrlFrom(request)));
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
