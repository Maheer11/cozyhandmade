import NewsletterForm from "@/components/NewsletterForm";
import { type Review } from "@/components/SocialProofSection";
import HomeReviews from "@/components/home/HomeReviews";
import HomeFeaturedGrid from "@/components/HomeFeaturedGrid";
import { type FeaturedPieceCardData } from "@/components/FeaturedPiecesSection";
import { createClient } from "@/lib/supabase/server";
import { getStockedCategories } from "@/lib/db-categories";
import { getLikeCounts } from "@/lib/likes-server";
import { pickHeroRows } from "@/lib/hero";
import PrivateAccessIntro from "@/components/intro/PrivateAccessIntro";
import PebbleLogo from "@/components/brand/PebbleLogo";
import StoreTabs from "@/components/home/StoreTabs";
import CampaignHero from "@/components/home/CampaignHero";
import CustomOrderTag from "@/components/home/CustomOrderTag";
import CategoryTiles from "@/components/home/CategoryTiles";
import InStockRail, { type RailProduct } from "@/components/home/InStockRail";
import HomeBespoke from "@/components/home/HomeBespoke";
import MadeForYou from "@/components/home/MadeForYou";
import { getCustomPieces } from "@/lib/custom-pieces";
import {
  FEATURED_PIECE_STOCK_SELECT,
  featuredPieceMaxQuantity,
  isFeaturedPieceSoldOut,
  type FeaturedPieceStockSource,
} from "@/lib/featured-piece-stock";

/** What a card needs to decide whether "Add to bag" is possible. */
interface DbChoices {
  colors?: string[] | null;
  sizes?: string[] | null;
  variant_price?: Record<string, number> | null;
}

/**
 * True when the customer has a size, colour or tier to pick. Those items can't
 * be added from a card (the cart line would have no selection, and the price
 * and stock depend on it), so their cards link to the page instead.
 */
function hasChoices(row: DbChoices): boolean {
  return (
    (row.colors?.length ?? 0) > 0 ||
    (row.sizes?.length ?? 0) > 0 ||
    Object.keys(row.variant_price ?? {}).length > 0
  );
}

/** A featured_pieces row for a card, plus the linked product's stock. */
type DbHeroFeaturedPiece = FeaturedPieceCardData & FeaturedPieceStockSource & DbChoices;

// Featured Pieces no longer carry their own stock (migration 013): they take
// it from the product they link to, and `sold_out` on the row survives only as
// a manual override on top of that. Both halves have to be resolved before the
// card is rendered, or the storefront advertises pieces it cannot sell.
/** The drawing used when a product has no photo. Never shown in the featured grid. */
const PLACEHOLDER_IMAGE = "/images/placeholder.jpg";

const FEATURED_PIECE_CARD_COLUMNS =
  `id, name, product_image, lifestyle_image, sold_out, is_handmade, price, discount_price, colors, sizes, variant_price, shipping_weight_grams, ${FEATURED_PIECE_STOCK_SELECT}`;

function toCard(row: DbHeroFeaturedPiece): FeaturedPieceCardData {
  const soldOut = isFeaturedPieceSoldOut(row);
  const maxQuantity = featuredPieceMaxQuantity(row);
  return {
    ...row,
    sold_out: soldOut,
    // Same price rule as the piece's page and checkout: discount_price wins.
    quickAdd:
      !soldOut && maxQuantity > 0 && !hasChoices(row)
        ? {
            id: row.id,
            name: row.name,
            price: row.discount_price ?? row.price,
            image: row.product_image,
            source: "featured_piece",
            maxQuantity,
            shippingWeightGrams: row.shipping_weight_grams ?? null,
          }
        : null,
  };
}

/** The products columns a card needs, before normalisation. */
const PRODUCT_CARD_COLUMNS =
  "id, name, image, images, price, original_price, stock_quantity, in_stock, is_handmade, created_at, colors, sizes, variant_price, shipping_weight_grams";

/** The products columns the hero needs, before normalisation. */
interface DbHeroProduct extends DbChoices {
  shipping_weight_grams?: number | null;
  id: string;
  name: string;
  image: string | null;
  images: string[] | null;
  price: number;
  original_price: number | null;
  stock_quantity: number;
  in_stock: boolean;
  is_handmade: boolean;
  created_at: string;
}


/** A row for "In stock now". */
function toRailProduct(p: DbHeroProduct): RailProduct {
  return {
    id: p.id,
    name: p.name,
    image: p.image ?? PLACEHOLDER_IMAGE,
    price: p.price,
    wasPrice: p.original_price,
    stockQuantity: p.stock_quantity,
  };
}

interface DbReview {
  screenshot: string;
  platform: "whatsapp" | "instagram";
  customer_label: string | null;
  location: string | null;
  review_date: string | null;
}

export default async function HomePage() {
  const supabase = await createClient();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = supabase as any;
  // ── Homepage "Featured pieces" grid ──
  // ONLY what the owner adds in /admin/featured-pieces and switches "Show on
  // homepage" on for, in their display order. Owner's decision (2026-12-04):
  // products no longer feed this grid (their old show_on_homepage column is
  // left in the database but unused); which products headline the homepage
  // is chosen in /admin/hero instead. (Still named "hero" here for history.)
  const { data: dbHeroPieces } = await db
    .from("featured_pieces")
    .select(FEATURED_PIECE_CARD_COLUMNS)
    .eq("show_on_homepage", true)
    .order("display_order", { ascending: true });

  // Custom pieces (/admin/custom-pieces): the phone grid and the desktop tiles.
  // Started now, awaited where they render, so the read overlaps the others.
  const customPiecesPromise = getCustomPieces(db);

  // Reviews are admin-managed (/admin/reviews) — no more hardcoded array.
  const { data: dbReviews } = await db
    .from("reviews")
    .select("*")
    .order("display_order", { ascending: true });

  const reviews: Review[] = (dbReviews ?? []).map((r: DbReview) => ({
    screenshot: r.screenshot,
    platform: r.platform,
    customerLabel: r.customer_label ?? undefined,
    location: r.location ?? undefined,
    date: r.review_date ?? undefined,
  }));

  // Both tables normalised onto FeaturedPieceCardData + a `source`
  // discriminator (same naming as cart items — see CartContext /
  // lib/checkout/repriceItems.ts), because the two ids live under different
  // detail routes and the grid renders them side by side.
  const heroPieces: FeaturedPieceCardData[] = ((dbHeroPieces ?? []) as DbHeroFeaturedPiece[]).map(
    (p) => ({ ...toCard(p), source: "featured_piece" as const })
  );

  // A product whose Featured Piece the owner has marked sold out in the admin
  // dashboard is off sale, whatever its own stock number says, so it must not
  // headline the hero or the "In stock now" row.
  const { data: dbPulled } = await db
    .from("featured_pieces")
    .select("product_id")
    .eq("sold_out", true);
  const pulledProductIds = new Set(
    ((dbPulled ?? []) as { product_id: string | null }[]).flatMap((r) => (r.product_id ? [r.product_id] : [])),
  );

  // "In stock now": the products the owner picked in /admin/hero first, in
  // their order (products.hero_position, migration 020), then everything else
  // that can be bought right now, newest first, the same order /products
  // lists them. Sold-out pieces are always left out.
  const showcaseQuery = (columns: string) =>
    db.from("products").select(columns).gt("stock_quantity", 0).order("created_at", { ascending: false });
  const withHero = await showcaseQuery(`${PRODUCT_CARD_COLUMNS}, category, hero_position`);
  // Migration 020 not applied yet: no hero_position column. Old behaviour.
  const { data: dbShowcase } = withHero.error
    ? await showcaseQuery(`${PRODUCT_CARD_COLUMNS}, category`)
    : withHero;
  const showcaseRows = pickHeroRows(
    ((dbShowcase ?? []) as (DbHeroProduct & { category: string; hero_position?: number | null })[])
      .filter((p) => !pulledProductIds.has(p.id)),
  );
  const railProducts = showcaseRows.slice(0, 12).map(toRailProduct);
  // Like totals for the hearts on those cards. Started now, awaited later, so
  // the round trip overlaps the categories read.
  const railLikesPromise = getLikeCounts(railProducts.map((p) => ({ source: "product" as const, id: p.id })));

  // Featured Pieces only, by display_order.
  const heroItems = heroPieces;

  // Categories that hold products (Admin → Categories).
  const categories = await getStockedCategories(supabase);

  const railLikes = await railLikesPromise;
  const customPieces = await customPiecesPromise;

  // Only what the owner picked ("Show on homepage") AND that has a real photo.
  // Owner's decision (2026-12-04): no automatic fill-in and no placeholder
  // drawing; with nothing picked the whole section stays hidden
  // (HomeFeaturedGrid renders nothing for an empty list).
  // Sold-out pieces keep their place in the owner's order but move behind
  // everything buyable (the sort is stable), so the first row a visitor sees
  // is all things they can add to the cart. The hero's product stays in the
  // grid too: the owner prefers the full row of picks to one fewer card with
  // a gap at the end.
  const homepageItems = heroItems
    .filter((item) => !!item.product_image && item.product_image !== PLACEHOLDER_IMAGE)
    .sort((a, b) => Number(a.sold_out) - Number(b.sold_out));

  return (
    <>
      {/* "Private access" intro: homepage only, first visit only, an overlay
          over the store (which still renders below). docs/DESIGN.md §7. */}
      <PrivateAccessIntro />

      {/* ══════════════════════════════════════════════
          "Fashion shop" homepage (option D, owner's pick 2026-12-26). One
          set of sections for phones and desktop: photos run edge to edge,
          flat square tiles, caps headings, the "Make custom order" button.
          On very wide screens the page stops growing at the same widths as
          the header and footer (3xl, 4xl).
      ══════════════════════════════════════════════ */}
      <div className="mx-auto w-full 3xl:max-w-[96rem] 4xl:max-w-[118rem]">
        <StoreTabs />
        {/* Phones and tablets: the "Have it made for you" tag. Desktop: the
            photo + orange hero. Only one shows, so one h1 on screen. */}
        <CustomOrderTag pieces={customPieces} />
        <CampaignHero />

        {/* Her categories (Admin → Categories), photo tiles */}
        <CategoryTiles categories={categories} />

        {/* Buyable today, with like hearts */}
        <InStockRail products={railProducts} initialLikes={railLikes} />

        <HomeBespoke />

        {/* Custom pieces (Admin → Custom pieces) */}
        <MadeForYou pieces={customPieces} />

        {/* /admin/featured-pieces items with "Show on homepage" on, sold out last */}
        <HomeFeaturedGrid items={homepageItems} />

        {/* Real customer screenshots (/admin/reviews) */}
        <HomeReviews reviews={reviews} />

        {/* ══════════════════════════════════════════════
            JOIN THE CIRCLE — newsletter on a brown band. Milk text and a
            milk button (never burgundy on brown). The pebble logo stays
            above the heading (docs/DESIGN.md §6b).
        ══════════════════════════════════════════════ */}
        <section id="newsletter" aria-labelledby="newsletter-heading" className="mt-12 border-b border-milk/20 bg-brown px-4 py-12 text-milk lg:mt-20 lg:grid lg:grid-cols-2 lg:items-end lg:gap-16 lg:px-8 lg:py-16">
          <div>
            <PebbleLogo
              surface="brown"
              className="mb-6 h-36 w-full max-w-xs lg:h-40"
              pebbleClassName="h-[82%]"
              patternScale={0.6}
            />
            <h2 id="newsletter-heading" className="font-heading text-2xl font-semibold uppercase leading-[30px] lg:text-4xl lg:leading-[42px]">
              Join the circle
            </h2>
            <p className="mt-2 font-body text-sm leading-[22px] lg:mt-3 lg:text-base lg:leading-[26px]">
              New pieces and restocks reach our circle first.
            </p>
          </div>
          <div className="mt-6 lg:mt-0">
            <NewsletterForm tone="dark" />
          </div>
        </section>
      </div>
    </>
  );
}
