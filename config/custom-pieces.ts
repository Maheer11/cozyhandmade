// Custom order catalogue: the pieces a customer can have made, shown on the
// homepage ("What shall we make for you?"), /custom-order and
// /custom-order/[slug]. From the chosen design (2026-12-24).
//
// PLACEHOLDERS, for the owner to confirm before launch:
// - names, tabs and sizes come from the design, not from the studio
// - every price is null: no price has been set yet. A null price is shown as
//   "Price to be confirmed", never as €0.00
// - shippingWeightGrams is null: delivery shows "To be confirmed" until set
// - the pieces and their photos are edited in /admin/custom-pieces (table
//   custom_pieces, migration 023); the list below is only the fallback until
//   that migration is applied. A piece without a photo shows a plain colour
//   block
//
// Paying for a named piece straight away needs fixed prices, which don't exist
// yet. While CUSTOM_ORDER_PAYMENTS_OPEN is false, a piece has two steps (details,
// your details) and sends a request; the owner replies with a payment link
// (Admin → Custom orders). The delivery and payment steps are kept for later.

export const CUSTOM_ORDER_PAYMENTS_OPEN = false;

export const CUSTOM_PIECE_TABS = ["Throws", "Baby", "Bags", "Baskets"] as const;
export type CustomPieceTab = (typeof CUSTOM_PIECE_TABS)[number];

/** "When?" choices. Free text is never offered here. */
export const WHEN_OPTIONS = ["No rush", "In a month", "Sooner"] as const;
export type WhenOption = (typeof WHEN_OPTIONS)[number];

export interface CustomPieceSize {
  name: string;
  /** Price in EUR. null = not set yet (shown as "Price to be confirmed"). */
  priceEUR: number | null;
}

export interface CustomPiece {
  /** URL part: /custom-order/<slug>. */
  slug: string;
  name: string;
  tab: CustomPieceTab;
  /** Photo URL (Cloudinary or a /images/ site photo), or null for a plain colour block. */
  image: string | null;
  /** Required when image is set. */
  imageAlt: string;
  sizes: CustomPieceSize[];
  /** Parcel weight for the delivery price. null = not set yet. */
  shippingWeightGrams: number | null;
}

const SIZES: CustomPieceSize[] = [
  { name: "Small", priceEUR: null },
  { name: "Medium", priceEUR: null },
  { name: "Large", priceEUR: null },
  { name: "XL", priceEUR: null },
];

/**
 * A piece with the shared sizes. Sizes, prices and parcel weights per piece
 * come with the custom order backend (Phase 2).
 */
export function makeCustomPiece(
  slug: string,
  name: string,
  tab: CustomPieceTab,
  image: string | null,
  imageAlt: string,
): CustomPiece {
  return { slug, name, tab, image, imageAlt: image ? imageAlt : "", sizes: SIZES, shippingWeightGrams: null };
}

const TOTE_PHOTO =
  "https://res.cloudinary.com/dr8tokw2e/image/upload/f_auto,q_auto,w_1600,c_limit/v1784120497/new-in-product/v9qvjiptopdjx2ymp9xp.jpg";

/**
 * The starting pieces. Once migration 023 is applied the site reads the
 * pieces from the custom_pieces table (edited in /admin/custom-pieces), and
 * this list is only the fallback while the table doesn't exist yet. The
 * migration seeds the same pieces in the same order.
 */
export const CUSTOM_PIECES: CustomPiece[] = [
  makeCustomPiece("chunky-throw", "Chunky throw", "Throws", "/images/tbk1.JPG", "A wine red chunky knit throw over a white sofa"),
  makeCustomPiece("top-handle-bag", "Top-handle bag", "Bags", TOTE_PHOTO, "A brown crochet tote bag with a long tassel and a Cozi tag"),
  makeCustomPiece("moses-basket", "Moses basket", "Baskets", "/images/newhome1.jpg", "Crochet baskets stacked on a table"),
  makeCustomPiece("striped-baby-blanket", "Striped baby blanket", "Baby", "/images/baby-blanket.jpg", "A lilac, pink and white striped baby blanket in a cot"),
  makeCustomPiece("tasselled-throw", "Tasselled throw", "Throws", "/images/TB1.jpg", "A navy chunky throw with tassels on a sofa"),
  makeCustomPiece("soft-baby-blanket", "Soft baby blanket", "Baby", "/images/newhome2.jpg", "Pink and lilac baby blankets tied with ribbon"),
  makeCustomPiece("striped-throw", "Striped throw", "Throws", "/images/blanket-room2.jpg", "A mustard and white striped chunky throw on an armchair"),
  makeCustomPiece("small-basket", "Small basket", "Baskets", "/images/newhome1.jpg", "Three small crochet baskets stacked on a table"),
];

/** The "Something else" request (no payment): /custom-order/something-else. */
export const SOMETHING_ELSE_SLUG = "something-else";

/** The lowest set price of a piece, or null when none is set. */
export function lowestPriceEUR(piece: CustomPiece): number | null {
  const prices = piece.sizes.map((s) => s.priceEUR).filter((p): p is number => p != null && p > 0);
  return prices.length ? Math.min(...prices) : null;
}

/** The price of one size, or null when not set. Never 0. */
export function sizePriceEUR(piece: CustomPiece, size: string): number | null {
  const p = piece.sizes.find((s) => s.name === size)?.priceEUR ?? null;
  return p != null && p > 0 ? p : null;
}
