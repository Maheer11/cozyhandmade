import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { isAdminEmail } from "@/lib/auth/isAdmin";
import { validateCustomPieceInput } from "@/lib/custom-pieces";

// Edit or delete a custom piece (/admin/custom-pieces). Admin only; writes
// with the service role. The slug (the piece's link) never changes.

async function isAdmin() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  return isAdminEmail(user?.email);
}

export async function PATCH(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  try {
    if (!(await isAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const { slug } = await params;

    const checked = validateCustomPieceInput(await request.json().catch(() => null));
    if ("error" in checked) return NextResponse.json({ error: checked.error }, { status: 400 });

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db = createAdminClient() as any;
    const { data, error } = await db
      .from("custom_pieces")
      .update({ ...checked.value, updated_at: new Date().toISOString() })
      .eq("slug", slug)
      .select("slug");
    if (error) {
      console.error("custom_pieces update failed", error.message);
      return NextResponse.json({ error: "Couldn't save the piece. Please try again." }, { status: 500 });
    }
    if (!data?.length) return NextResponse.json({ error: "That piece no longer exists." }, { status: 404 });
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  try {
    if (!(await isAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const { slug } = await params;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db = createAdminClient() as any;
    const { error } = await db.from("custom_pieces").delete().eq("slug", slug);
    if (error) {
      console.error("custom_pieces delete failed", error.message);
      return NextResponse.json({ error: "Couldn't delete the piece. Please try again." }, { status: 500 });
    }
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
