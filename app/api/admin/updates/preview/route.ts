import { NextResponse } from "next/server";
import { adminEmail, serverError, unauthorized } from "@/lib/updates/auth";
import { preview } from "@/lib/updates/service";
import { siteUrlFrom } from "@/lib/subscribe/service";

/**
 * Renders { subject, previewText, blocks } with the same function the sends
 * use, and returns the HTML, the plain text and the validation messages.
 * Reads and writes nothing.
 */
export async function POST(request: Request) {
  if (!(await adminEmail())) return unauthorized();
  try {
    const body = await request.json().catch(() => ({}));
    const p = preview(body, siteUrlFrom(request));
    return NextResponse.json({
      html: p.html,
      text: p.text,
      errors: p.errors,
      warnings: p.warnings,
    });
  } catch (err) {
    return serverError(err);
  }
}
