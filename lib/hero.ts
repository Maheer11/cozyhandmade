// "Homepage hero" (migration 020): which products the hero shows.
// Shared by the homepage, the admin page and the save route.

/** Most slides the owner can pick. Plenty for a hero; keeps the page light. */
export const HERO_MAX = 20;

/**
 * The hero's rows, from the in-stock products (already newest first):
 * the owner's picks in their order, or, if none of the picks is in stock,
 * every in-stock product, so the hero is never empty.
 */
export function pickHeroRows<T extends { hero_position?: number | null }>(rows: T[]): T[] {
  const picked = rows
    .filter((r) => typeof r.hero_position === "number")
    .sort((a, b) => (a.hero_position as number) - (b.hero_position as number));
  return picked.length > 0 ? picked : rows;
}

/**
 * Validates the admin's list of product ids: an array of distinct, non-empty
 * strings, at most HERO_MAX. Returns the cleaned list or an error message.
 */
export function parseHeroIds(input: unknown): { ids: string[] } | { error: string } {
  if (!Array.isArray(input)) return { error: "productIds must be a list." };
  const ids: string[] = [];
  for (const v of input) {
    if (typeof v !== "string" || !v.trim() || v.length > 100) return { error: "Each product id must be text." };
    if (!ids.includes(v)) ids.push(v);
  }
  if (ids.length > HERO_MAX) return { error: `Pick at most ${HERO_MAX} products.` };
  return { ids };
}
