import { createClient } from "@/lib/supabase/server";
import { getPulledProductIds, mapProduct, withPulledFromSale, type DbProduct } from "@/lib/db-products";
import { mapCategoriesWithFallback, type DbCategory } from "@/lib/db-categories";
import ProductsContent from "@/components/ProductsContent";

export default async function ProductsPage() {
  const supabase = await createClient();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = supabase as any;

  const { data } = await db
    .from("products")
    .select("*")
    .order("created_at", { ascending: false });

  const { data: categoryRows } = await db
    .from("categories")
    .select("*") as { data: DbCategory[] | null };

  const pulled = await getPulledProductIds(db);
  const regularProducts = ((data ?? []) as DbProduct[]).map((p) => withPulledFromSale(mapProduct(p), pulled));
  const allProducts = regularProducts;

  const resolvedCategories = mapCategoriesWithFallback(
    categoryRows ?? [],
    data ?? []
  );

  // Only show categories that actually have a product in them — the
  // Curated Categories slider should reflect real inventory, not the full
  // admin-managed list. A category reappears on its own the moment a
  // product is added to it, no admin action needed.
  const availableCategories = resolvedCategories.filter((cat) =>
    allProducts.some((p) => p.category === cat.id)
  );

  return <ProductsContent products={allProducts} categories={availableCategories} />;
}
