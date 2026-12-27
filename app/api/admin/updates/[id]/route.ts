import { NextResponse } from "next/server";
import { adminEmail, serverError, unauthorized } from "@/lib/updates/auth";
import { deleteDraft, realUpdatesDeps, saveDraft, toDto } from "@/lib/updates/service";
import { siteUrlFrom } from "@/lib/subscribe/service";

type Ctx = { params: Promise<{ id: string }> };

const LOCKED = "This update has already been sent (or is sending) and can't be changed.";

export async function GET(request: Request, { params }: Ctx) {
  if (!(await adminEmail())) return unauthorized();
  try {
    const { id } = await params;
    const row = await realUpdatesDeps(siteUrlFrom(request)).store.get(id);
    if (!row) return NextResponse.json({ error: "Not found" }, { status: 404 });
    return NextResponse.json({ update: toDto(row) });
  } catch (err) {
    return serverError(err);
  }
}

/** Saves the draft's { subject, previewText, blocks }. */
export async function PATCH(request: Request, { params }: Ctx) {
  if (!(await adminEmail())) return unauthorized();
  try {
    const { id } = await params;
    const body = await request.json().catch(() => ({}));
    const r = await saveDraft(id, body, realUpdatesDeps(siteUrlFrom(request)));
    if (r.kind === "not_found") return NextResponse.json({ error: "Not found" }, { status: 404 });
    if (r.kind === "locked") return NextResponse.json({ error: LOCKED }, { status: 409 });
    return NextResponse.json({ update: toDto(r.row) });
  } catch (err) {
    return serverError(err);
  }
}

/** Deletes a draft (never a sent update). */
export async function DELETE(request: Request, { params }: Ctx) {
  if (!(await adminEmail())) return unauthorized();
  try {
    const { id } = await params;
    const r = await deleteDraft(id, realUpdatesDeps(siteUrlFrom(request)));
    if (r === "not_found") return NextResponse.json({ error: "Not found" }, { status: 404 });
    if (r === "locked") return NextResponse.json({ error: LOCKED }, { status: 409 });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return serverError(err);
  }
}
