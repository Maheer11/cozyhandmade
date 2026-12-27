import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isAdminEmail } from "@/lib/auth/isAdmin";
import { parseHeroIds } from "@/lib/hero";

/**
 * Replaces the homepage hero selection with { productIds } (in slide order).
 * An empty list clears it, and the homepage goes back to "every in-stock
 * product". Admin only; the write goes through set_homepage_hero (migration
 * 020), which only the service role may call.
 */
export async function PUT(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!isAdminEmail(user?.email)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => ({}));
  const parsed = parseHeroIds((body as { productIds?: unknown }).productIds);
  if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });

  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db = createAdminClient() as any;

    if (parsed.ids.length > 0) {
      const { data: found, error } = await db.from("products").select("id").in("id", parsed.ids);
      if (error) throw error;
      const known = new Set(((found ?? []) as { id: string }[]).map((r) => r.id));
      const missing = parsed.ids.filter((id) => !known.has(id));
      if (missing.length) {
        return NextResponse.json({ error: "Some products no longer exist. Reload the page and try again." }, { status: 409 });
      }
    }

    const { error } = await db.rpc("set_homepage_hero", { p_ids: parsed.ids });
    if (error) {
      console.error("Homepage hero: save failed:", error.message);
      const notMigrated = /set_homepage_hero|hero_position|schema cache/i.test(error.message);
      return NextResponse.json(
        {
          error: notMigrated
            ? "The hero isn't set up in the database yet. Apply lib/supabase/migrations/020_homepage_hero.sql in Supabase."
            : "Couldn't save the hero. Try again.",
        },
        { status: notMigrated ? 503 : 500 },
      );
    }
    return NextResponse.json({ ok: true, count: parsed.ids.length });
  } catch (err) {
    console.error("Homepage hero: unexpected error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
