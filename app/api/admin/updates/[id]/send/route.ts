import { NextResponse } from "next/server";
import { adminEmail, serverError, unauthorized } from "@/lib/updates/auth";
import { realUpdatesDeps, sendToAll } from "@/lib/updates/service";
import { siteUrlFrom } from "@/lib/subscribe/service";

// Counting the segment, creating and sending the broadcast are three Resend
// calls; give them room beyond the default function timeout.
export const maxDuration = 60;

/** Sends the saved update to every subscriber as a Resend Broadcast. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const admin = await adminEmail();
  if (!admin) return unauthorized();
  try {
    const { id } = await params;
    const r = await sendToAll(id, admin, realUpdatesDeps(siteUrlFrom(request)));
    switch (r.kind) {
      case "sent":
        return NextResponse.json({ ok: true, recipientCount: r.recipientCount });
      case "disabled":
        return NextResponse.json(
          { error: "Sending to subscribers is switched off here. It only works on the live site with UPDATES_BROADCAST_ENABLED=true. Use Send test." },
          { status: 403 },
        );
      case "not_found":
        return NextResponse.json({ error: "Not found" }, { status: 404 });
      case "already_sent":
        return NextResponse.json({ error: "This update has already been sent." }, { status: 409 });
      case "busy":
        return NextResponse.json({ error: "This update is already being sent." }, { status: 409 });
      case "invalid":
        return NextResponse.json({ error: "Fix these first.", errors: r.errors }, { status: 422 });
      case "no_recipients":
        return NextResponse.json({ error: "There are no subscribers to send to." }, { status: 409 });
      case "not_configured":
        return NextResponse.json({ error: "EMAIL_FROM isn't set on the server." }, { status: 503 });
      case "error":
        return NextResponse.json({ error: r.message }, { status: 502 });
    }
  } catch (err) {
    return serverError(err);
  }
}
