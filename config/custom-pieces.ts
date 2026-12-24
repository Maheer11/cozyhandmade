// Custom order catalogue: the pieces a customer can have made, shown on the
// homepage ("What shall we make for you?"), /custom-order and
// /custom-order/[slug]. From the chosen design (2026-12-24).
//
// PLACEHOLDERS, for the owner to confirm before launch:
// - names, tabs and sizes come from the design, not from the studio
// - every price is null: no price has been set yet. A null price is shown as
//   "Price to be confirmed", never as €0.00
// - shippingWeightGrams is null: delivery shows "To be confirmed" until set
// - photos are existing site photos that match the piece; null shows a plain
//   colour block instead of a photo
//
// Card payment for custom pieces needs the backend (Phase 2). Until then
// CUSTOM_ORDER_PAYMENTS_OPEN stays false and the payment step says so.

export const CUSTOM_ORDER_PAYMENTS_OPEN = false;

/** Link to the custom order terms. null until the owner has the wording. */
export const CUSTOM_ORDER_TERMS_HREF: string | null = null;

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
  /** Site photo (public/), or null for a plain colour block. */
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

export const CUSTOM_PIECES: CustomPiece[] = [
  {
    slug: "chunky-throw",
    name: "Chunky throw",
    tab: "Throws",
    image: "/images/tbk1.JPG",
    imageAlt: "A wine red chunky knit throw over a white sofa",
    sizes: SIZES,
    shippingWeightGrams: null,
  },
  {
    slug: "tasselled-throw",
    name: "Tasselled throw",
    tab: "Throws",
    image: "/images/TB1.jpg",
    imageAlt: "A navy chunky throw with tassels on a sofa",
    sizes: SIZES,
    shippingWeightGrams: null,
  },
  {
    slug: "soft-baby-blanket",
    name: "Soft baby blanket",
    tab: "Baby",
    image: "/images/newhome2.jpg",
    imageAlt: "Pink and lilac baby blankets tied with ribbon",
    sizes: SIZES,
    shippingWeightGrams: null,
  },
  {
    slug: "top-handle-bag",
    name: "Top-handle bag",
    tab: "Bags",
    image: null,
    imageAlt: "",
    sizes: SIZES,
    shippingWeightGrams: null,
  },
  {
    slug: "moses-basket",
    name: "Moses basket",
    tab: "Baskets",
    image: null,
    imageAlt: "",
    sizes: SIZES,
    shippingWeightGrams: null,
  },
  {
    slug: "striped-throw",
    name: "Striped throw",
    tab: "Throws",
    image: "/images/blanket-room2.jpg",
    imageAlt: "A mustard and white striped chunky throw on an armchair",
    sizes: SIZES,
    shippingWeightGrams: null,
  },
  {
    slug: "striped-baby-blanket",
    name: "Striped baby blanket",
    tab: "Baby",
    image: "/images/baby-blanket.jpg",
    imageAlt: "A lilac, pink and white striped baby blanket in a cot",
    sizes: SIZES,
    shippingWeightGrams: null,
  },
  {
    slug: "small-basket",
    name: "Small basket",
    tab: "Baskets",
    image: "/images/newhome1.jpg",
    imageAlt: "Three small crochet baskets stacked on a table",
    sizes: SIZES,
    shippingWeightGrams: null,
  },
];

/** The "Something else" request (no payment): /custom-order/something-else. */
export const SOMETHING_ELSE_SLUG = "something-else";

export function findCustomPiece(slug: string): CustomPiece | undefined {
  return CUSTOM_PIECES.find((p) => p.slug === slug);
}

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

/** Desktop homepage tiles (design E), by slug. */
export const DESKTOP_HERO_TILES = {
  large: { slug: "chunky-throw", title: "Throw", sub: "Chunky, soft and made to your size and colours" },
  middle: { slug: "top-handle-bag", title: "Bag" },
  rightTop: { slug: "moses-basket", title: "Moses basket" },
  rightBottom: { slug: "striped-baby-blanket", title: "Baby blanket" },
} as const;
