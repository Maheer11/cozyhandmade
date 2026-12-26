// Custom pieces from the database (table custom_pieces, migration 023), edited
// by the owner in /admin/custom-pieces. Used by the homepage, /custom-order
// and /custom-order/<slug>.
//
// If the table can't be read (migration 023 not applied yet), the fixed list
// in config/custom-pieces.ts is used instead, so the site never shows an
// empty "What shall we make for you?".

import {
  CUSTOM_PIECES,
  CUSTOM_PIECE_TABS,
  SOMETHING_ELSE_SLUG,
  makeCustomPiece,
  type CustomPiece,
  type CustomPieceTab,
} from "@/config/custom-pieces";

export interface CustomPieceRow {
  slug: string;
  name: string;
  tab: string;
  image: string | null;
  image_alt: string;
  display_order: number;
}

export const CUSTOM_PIECE_COLUMNS = "slug, name, tab, image, image_alt, display_order";

export function isCustomPieceTab(value: unknown): value is CustomPieceTab {
  return typeof value === "string" && (CUSTOM_PIECE_TABS as readonly string[]).includes(value);
}

export function rowToCustomPiece(row: CustomPieceRow): CustomPiece {
  const tab = isCustomPieceTab(row.tab) ? row.tab : CUSTOM_PIECE_TABS[0];
  return makeCustomPiece(row.slug, row.name, tab, row.image || null, row.image_alt ?? "");
}

/** Every piece, in the owner's order. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function getCustomPieces(db: any): Promise<CustomPiece[]> {
  const { data, error } = await db
    .from("custom_pieces")
    .select(CUSTOM_PIECE_COLUMNS)
    .order("display_order", { ascending: true })
    .order("created_at", { ascending: true });
  if (error) return CUSTOM_PIECES;
  return ((data ?? []) as CustomPieceRow[]).map(rowToCustomPiece);
}

/* ── Admin input ─────────────────────────────────────────────────────────── */

export const CUSTOM_PIECE_NAME_MAX = 60;
export const CUSTOM_PIECE_ALT_MAX = 200;

/** "Top-handle bag" → "top-handle-bag". Fixed once the piece is created. */
export function slugifyPieceName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/g, "");
}

/** Photos may come from the site's own /images folder or from Cloudinary uploads. */
export function isAllowedPieceImage(url: string): boolean {
  if (/^\/images\/[A-Za-z0-9._-]+$/.test(url)) return true;
  try {
    const u = new URL(url);
    return u.protocol === "https:" && u.hostname === "res.cloudinary.com";
  } catch {
    return false;
  }
}

export interface CustomPieceInput {
  name: string;
  tab: CustomPieceTab;
  image: string | null;
  image_alt: string;
  display_order: number;
}

/** Checks what the admin form sends. Returns the clean values or the first problem, in plain words. */
export function validateCustomPieceInput(body: unknown): { value: CustomPieceInput } | { error: string } {
  const b = (body ?? {}) as Record<string, unknown>;
  const name = typeof b.name === "string" ? b.name.trim() : "";
  if (!name) return { error: "Give the piece a name." };
  if (name.length > CUSTOM_PIECE_NAME_MAX) return { error: `Keep the name under ${CUSTOM_PIECE_NAME_MAX} characters.` };

  if (!isCustomPieceTab(b.tab)) return { error: `Choose a tab: ${CUSTOM_PIECE_TABS.join(", ")}.` };

  const image = typeof b.image === "string" && b.image.trim() ? b.image.trim() : null;
  if (image && !isAllowedPieceImage(image)) return { error: "That photo link isn't allowed. Upload the photo instead." };

  const image_alt = typeof b.image_alt === "string" ? b.image_alt.trim() : "";
  if (image && !image_alt) return { error: "Describe the photo (for people who can't see it)." };
  if (image_alt.length > CUSTOM_PIECE_ALT_MAX) return { error: `Keep the photo description under ${CUSTOM_PIECE_ALT_MAX} characters.` };

  const order = Number(b.display_order ?? 0);
  if (!Number.isInteger(order) || order < 0 || order > 9999) return { error: "Order must be a whole number from 0 to 9999." };

  return { value: { name, tab: b.tab, image, image_alt: image ? image_alt : "", display_order: order } };
}

/** /custom-order/request is the phone tag's request page, so no piece may use it. */
export const REQUEST_SLUG = "request";

/** Slugs that belong to the site's own pages, so a new piece can't take them. */
export function isReservedPieceSlug(slug: string): boolean {
  return slug === SOMETHING_ELSE_SLUG || slug === REQUEST_SLUG;
}
