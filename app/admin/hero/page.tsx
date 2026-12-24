import { createClient } from "@/lib/supabase/server";
import HeroManager, { type HeroProductOption } from "@/components/admin/hero/HeroManager";
import ViewOnSiteLink from "@/components/admin/ViewOnSiteLink";

// /admin/hero: pick the products the homepage hero shows, and their order.
// (The admin layout already restricts /admin to admins.)

export default async function AdminHeroPage() {
  const supabase = await createClient();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = supabase as any;

  const { data, error } = await db
    .from("products")
    .select("id, name, image, stock_quantity, hero_position")
    .order("name", { ascending: true });

  // Without migration 020 the hero_position column doesn't exist yet.
  const notMigrated = !!error;
  const products = ((data ?? []) as HeroProductOption[]).map((p) => ({
    ...p,
    hero_position: p.hero_position ?? null,
  }));

  return (
    <div className="p-8">
      <div className="flex items-start justify-between gap-4 mb-7">
        <div>
          <h1 className="text-2xl font-semibold text-gray-900">Homepage hero</h1>
          <p className="text-sm text-gray-500 mt-0.5 max-w-xl">
            The swipeable photos at the top of the homepage (one big photo on desktop, cards on phones).
            Pick the products and put them in order.
          </p>
        </div>
        <ViewOnSiteLink href="/" label="View homepage" size="md" />
      </div>

      {notMigrated ? (
        <div className="px-4 py-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm">
          The hero isn&apos;t set up in the database yet. Apply{" "}
          <code className="font-mono text-xs">lib/supabase/migrations/020_homepage_hero.sql</code> in Supabase.
        </div>
      ) : (
        <HeroManager products={products} />
      )}
    </div>
  );
}
