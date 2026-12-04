import { NextResponse } from "next/server";
import { adminEmail, serverError, unauthorized } from "@/lib/updates/auth";
import { createResendBroadcastsClient } from "@/lib/updates/resend-broadcasts";

/** How many contacts a broadcast would reach (segment members not unsubscribed). */
export async function GET() {
  if (!(await adminEmail())) return unauthorized();
  try {
    const r = await createResendBroadcastsClient().countRecipients();
    if (!r.ok) return NextResponse.json({ error: r.error }, { status: 502 });
    return NextResponse.json({ count: r.value });
  } catch (err) {
    return serverError(err);
  }
}
