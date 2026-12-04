import { NextResponse } from "next/server";
import { adminEmail, serverError, unauthorized } from "@/lib/updates/auth";
import { createDraft, realUpdatesDeps, toDto } from "@/lib/updates/service";
import { siteUrlFrom } from "@/lib/subscribe/service";

/** Drafts and sent history, newest first. */
export async function GET(request: Request) {
  if (!(await adminEmail())) return unauthorized();
  try {
    const { store } = realUpdatesDeps(siteUrlFrom(request));
    return NextResponse.json({ updates: (await store.list()).map(toDto) });
  } catch (err) {
    return serverError(err);
  }
}

/** Creates a draft from { subject, previewText, blocks }. */
export async function POST(request: Request) {
  if (!(await adminEmail())) return unauthorized();
  try {
    const body = await request.json().catch(() => ({}));
    const row = await createDraft(body, realUpdatesDeps(siteUrlFrom(request)));
    return NextResponse.json({ update: toDto(row) }, { status: 201 });
  } catch (err) {
    return serverError(err);
  }
}
