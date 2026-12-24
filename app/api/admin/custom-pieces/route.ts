import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { isAdminEmail } from "@/lib/auth/isAdmin";
import { isReservedPieceSlug, slugifyPieceName, validateCustomPieceInput } from "@/lib/custom-pieces";

// Add a custom piece (/admin/custom-pieces/new). Admin only; writes with the
// service role (the table has no public write policy, migration 023).

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!isAdminEmail(user?.email)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const checked = validateCustomPieceInput(await request.json().catch(() => null));
    if ("error" in checked) return NextResponse.json({ error: checked.error }, { status: 400 });

    const base = slugifyPieceName(checked.value.name);
    if (!base) return NextResponse.json({ error: "The name needs at least one letter or number." }, { status: 400 });

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db = createAdminClient() as any;

    // The slug is the piece's link (/custom-order/<slug>) and is fixed from
    // here on. Add -2, -3… if the name is already taken.
    let slug = "";
    for (let n = 1; n <= 50 && !slug; n++) {
      const candidate = n === 1 ? base : `${base}-${n}`;
      if (isReservedPieceSlug(candidate)) continue;
      const { data: existing, error } = await db.from("custom_pieces").select("slug").eq("slug", candidate).maybeSingle();
      if (error) return NextResponse.json({ error: "Couldn't reach the pieces table. Has migration 023 been applied?" }, { status: 500 });
      if (!existing) slug = candidate;
    }
    if (!slug) return NextResponse.json({ error: "Too many pieces share this name. Choose another name." }, { status: 400 });

    const { error } = await db.from("custom_pieces").insert({ slug, ...checked.value });
    if (error) {
      console.error("custom_pieces insert failed", error.message);
      return NextResponse.json({ error: "Couldn't save the piece. Please try again." }, { status: 500 });
    }
    return NextResponse.json({ success: true, slug });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
