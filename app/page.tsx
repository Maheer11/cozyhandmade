import Image from "next/image";
import NewsletterForm from "@/components/NewsletterForm";
import ScrollReveal from "@/components/ScrollReveal";
import SocialProofSection, { type Review } from "@/components/SocialProofSection";
import HomeFeaturedGrid from "@/components/HomeFeaturedGrid";
import { type FeaturedPieceCardData } from "@/components/FeaturedPiecesSection";
import { createClient } from "@/lib/supabase/server";
import { getStockedCategories } from "@/lib/db-categories";
import { getLikeCounts } from "@/lib/likes-server";
import { pickHeroRows } from "@/lib/hero";
import PrivateAccessIntro from "@/components/intro/PrivateAccessIntro";
import PebbleLogo from "@/components/brand/PebbleLogo";
import CategoryTiles from "@/components/home/CategoryTiles";
import InStockRail, { type RailProduct } from "@/components/home/InStockRail";
import ShopHandmade, { type ShopHandmadeItem } from "@/components/home/ShopHandmade";
import HomeBanner from "@/components/custom-order/HomeBanner";
import PieceGrid from "@/components/custom-order/PieceGrid";
import BespokeProcess from "@/components/custom-order/BespokeProcess";
import DesktopHero from "@/components/custom-order/DesktopHero";
import { getCustomPieces } from "@/lib/custom-pieces";
import {
  FEATURED_PIECE_STOCK_SELECT,
  featuredPieceMaxQuantity,
  isFeaturedPieceSoldOut,
  type FeaturedPieceStockSource,
} from "@/lib/featured-piece-stock";

/**
 * The hero's trust row. Icons are drawn inline (24px grid, 1.5 stroke) rather
 * than pulled from an icon package, matching the rest of the codebase.
 */
const trustPoints = [
  {
    label: "Made by hand in Ireland",
    sub: "Stitched one at a time",
    // A running stitch — the wave is the thread, the gap is the needle's pass.
    icon: "M3 14c2.5-5 5 5 7.5 0S15 9 17.5 14M19.5 14h1.5",
  },
  {
    label: "Each piece is one of a kind",
    sub: "Creative patterns, never mass-made",
    // Sparkles (Heroicons v2, 24-outline).
    icon: "M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09z",
  },
  {
    label: "Premium materials",
    sub: "Chosen for comfort that lasts",
    // Three stacked threads.
    icon: "M4 7c4-3 12-3 16 0M4 12c4-3 12-3 16 0M4 17c4-3 12-3 16 0",
  },
  {
    label: "Gift wrap available",
    sub: "Ready to give",
    // A wrapped box: lid, body, and the ribbon's bow and drop.
    icon: "M3.75 8.25h16.5v3H3.75zM5.25 11.25v8.25h13.5v-8.25M12 8.25v11.25M12 8.25C10.5 5.25 7.5 4.5 7.5 6.375S10.5 8.25 12 8.25zM12 8.25c1.5-3 4.5-3.75 4.5-1.875S13.5 8.25 12 8.25z",
  },
];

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

/** The products columns the phone "In stock now" row needs. */
interface DbRailProduct {
  id: string;
  name: string;
  image: string | null;
  price: number;
  original_price: number | null;
  stock_quantity: number;
  colors: string[] | null;
  sizes: string[] | null;
  variant_price: Record<string, number> | null;
  shipping_weight_grams: number | null;
}

function toRailProduct(p: DbRailProduct): RailProduct {
  const hasOptions =
    (p.colors?.length ?? 0) > 0 || (p.sizes?.length ?? 0) > 0 || Object.keys(p.variant_price ?? {}).length > 0;
  return {
    id: p.id,
    name: p.name,
    image: p.image ?? "/images/placeholder.jpg",
    price: p.price,
    wasPrice: p.original_price,
    stockQuantity: p.stock_quantity,
    shippingWeightGrams: p.shipping_weight_grams,
    quickAdd: !hasOptions,
  };
}

interface DbReview {
  screenshot: string;
  platform: "whatsapp" | "instagram";
  customer_label: string | null;
  location: string | null;
  review_date: string | null;
}

/* ─── Marquee strip — refined, emoji-free ─────────── */
// Alternates the original ✦ star with a plain ◆ diamond, item by item.
const marqueeItems: { text: string; icon: "star" | "diamond" }[] = [
  { text: "Handcrafted in Ireland",    icon: "star" },
  { text: "Premium Materials",         icon: "diamond" },
  { text: "Cozi Blankets & Handbags",  icon: "star" },
  { text: "Baby Keepsakes",            icon: "diamond" },
  { text: "Creative Patterns",         icon: "star" },
];

/* ─── Testimonials ───────────────────────────────── */
const testimonials = [
  {
    quote:
      "The baby cardigan I ordered arrived beautifully wrapped. My daughter wore it home from hospital. It's already a family heirloom.",
    name: "Sarah M.",
    location: "London",
  },
  {
    quote:
      "I've never owned a handbag that gets so many compliments. The craftsmanship is extraordinary.",
    name: "Amara K.",
    location: "Manchester",
  },
  {
    quote:
      "My duvet is a work of art. I've had it three winters now and it just gets softer. Worth every penny.",
    name: "Claire B.",
    location: "Edinburgh",
  },
];

/* ─── Trust strip ────────────────────────────────── */
const trustItems = [
  { title: "Creative Lifestyle Company", subtitle: "Helping people create, connect & find comfort" },
  { title: "Handmade Products", subtitle: "Each piece stitched by hand, one at a time" },
  { title: "Creative Workshops", subtitle: "Slow down through hands-on making" },
  { title: "Inspire Talents", subtitle: "Helping young people discover theirs" },
];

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
  const marqueeDouble = [...marqueeItems, ...marqueeItems];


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

  // The hero shows the products the owner picked in /admin/hero, in their
  // order (products.hero_position, migration 020). With no picks in stock it
  // falls back to every product that can be bought right now, newest first,
  // the same order /products lists them. Sold-out pieces are always left out
  // so the hero never advertises one. `category` feeds the phone carousel's
  // category tabs.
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
  // "Shop handmade" (phones and tablets): the first two of those, with their
  // like totals. Started now, awaited later, so the round trip overlaps the
  // queries below.
  const shopHandmadeRows = showcaseRows.filter((p) => p.price > 0).slice(0, 2);
  const shopHandmadeItems: ShopHandmadeItem[] = shopHandmadeRows.map((p) => ({
    id: p.id,
    name: p.name,
    image: p.image ?? PLACEHOLDER_IMAGE,
    price: p.price,
  }));
  const heroLikesPromise = getLikeCounts(shopHandmadeRows.map((p) => ({ source: "product" as const, id: p.id })));

  // Featured Pieces only, by display_order.
  const heroItems = heroPieces;

  // Phone homepage: categories that hold products, and what's buyable today.
  const categories = await getStockedCategories(supabase);
  const { data: dbRail } = await db
    .from("products")
    .select("id, name, image, price, original_price, stock_quantity, colors, sizes, variant_price, shipping_weight_grams")
    .gt("stock_quantity", 0)
    .order("created_at", { ascending: false })
    .limit(12);
  const railProducts = ((dbRail ?? []) as DbRailProduct[])
    .filter((p) => !pulledProductIds.has(p.id))
    .map(toRailProduct);

  const heroLikes = await heroLikesPromise;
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
          HERO — custom orders first (chosen design, 2026-12-24).
          Phones and tablets (F1): brown banner, "What shall we make for
          you?" with tabs and the piece grid, "Something else in mind?", "The
          bespoke process", "Shop handmade". Desktop (E): heading, buttons
          and the mosaic of pieces with the "Your colours" card. Only one of
          the two is displayed at a time, so there is one h1 on screen.
      ══════════════════════════════════════════════ */}
      <div className="page-container pt-1.5 lg:hidden">
        <HomeBanner />
        <PieceGrid pieces={customPieces} className="pt-5" />
        <BespokeProcess className="mt-7" />
        <ShopHandmade items={shopHandmadeItems} initialLikes={heroLikes} />
      </div>
      <div className="hidden pb-12 lg:block">
        <DesktopHero pieces={customPieces} />
      </div>

      {/* ══════════════════════════════════════════════
          TRUST STRIP — four statements from lg; phones and tablets get the
          pill row (which adds free Dublin pickup and secure checkout).
      ══════════════════════════════════════════════ */}
      <section aria-label="Why Cozi Handmade" className="hidden lg:block bg-cream">
        <div className="page-container">
          <ul className="grid grid-cols-4 divide-x divide-line border-y border-line">
            {trustPoints.map(({ label, sub, icon }) => (
              <li key={label} className="flex items-center gap-3.5 px-6 py-7 first:pl-0 last:pr-0">
                <svg
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                  focusable="false"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={1.5}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="h-6 w-6 shrink-0 text-burgundy"
                >
                  <path d={icon} />
                </svg>
                <span className="flex flex-col gap-0.5">
                  <span className="font-body text-[15px] font-semibold text-brown">{label}</span>
                  <span className="font-body text-sm text-stone">{sub}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* SHOP BY CATEGORY — real categories that hold products (chips on phones, photo tiles from lg) */}
      <CategoryTiles categories={categories} />

      {/* IN STOCK NOW — buyable today, straight from the admin's stock numbers */}
      <InStockRail products={railProducts} />

      {/* ══════════════════════════════════════════════
          FEATURED PIECES — /admin/featured-pieces items with "Show on homepage" on, sold out last
      ══════════════════════════════════════════════ */}
      <HomeFeaturedGrid items={homepageItems} />

      {/* ══════════════════════════════════════════════
          OUR STORY — the company's four promises, beside a studio photo
      ══════════════════════════════════════════════ */}
      <section aria-labelledby="story-heading" className="bg-cream pt-12 lg:pt-24">
        <div className="page-container">
          <div className="grid grid-cols-1 items-center gap-8 rounded-block bg-peach p-6 sm:p-8 lg:grid-cols-2 lg:gap-16 lg:p-14">
            <div className="relative aspect-[4/3] overflow-hidden rounded-card bg-white/50 lg:aspect-auto lg:h-[30rem]">
              <Image
                src="/images/our-story.jpg"
                alt="Hands at work on a handmade Cozi piece"
                fill
                sizes="(min-width: 1024px) 44vw, 100vw"
                className="object-cover"
              />
            </div>
            <div className="min-w-0">
              <p className="type-eyebrow text-burgundy">{trustItems[0].title}</p>
              <h2 id="story-heading" className="type-h1 mt-3 text-balance text-brown">
                {trustItems[0].subtitle}
              </h2>
              <ul className="mt-6 space-y-5">
                {trustItems.slice(1).map(({ title, subtitle }) => (
                  <li key={title}>
                    <h3 className="type-h3 text-brown">{title}</h3>
                    <p className="type-small mt-1 text-brown">{subtitle}</p>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* ══════════════════════════════════════════════
          REVIEWS — real customer screenshots
      ══════════════════════════════════════════════ */}
      <SocialProofSection reviews={reviews} />

      {/* ══════════════════════════════════════════════
          NEWSLETTER — "Join the Circle"
      ══════════════════════════════════════════════ */}
      <section id="newsletter" className="relative overflow-hidden bg-cream py-12 lg:py-24">
        <ScrollReveal className="page-container">
          <div className="lg:grid lg:grid-cols-[1fr_1.1fr] lg:items-center lg:gap-10">
            {/* Scattered postcard collage — desktop only. Three photos at
                staggered rotations/sizes, like photos pinned to a corkboard.
                Hovering plays a quick zoom-and-brighten "flash" across the
                three photos in turn (studio-collage in globals.css). */}
            <div className="studio-collage relative hidden h-[420px] lg:block">
              <div className="absolute left-2 top-2 z-10 h-[70%] w-[62%] rotate-[-6deg] overflow-hidden rounded-card border-4 border-white shadow-soft">
                <Image
                  src="/images/blanket-room2.jpg"
                  alt="A handmade Cozi piece styled in a cozy room"
                  fill
                  sizes="30vw"
                  className="studio-collage-photo object-cover"
                  style={{ animationDelay: "0ms" }}
                />
              </div>
              <div className="absolute right-4 top-0 z-20 h-[52%] w-[46%] rotate-[5deg] overflow-hidden rounded-card border-4 border-white shadow-soft">
                <Image
                  src="/images/newhome2.jpg"
                  alt="Cozi handmade detail"
                  fill
                  sizes="20vw"
                  className="studio-collage-photo object-cover"
                  style={{ animationDelay: "120ms" }}
                />
              </div>
              <div className="absolute bottom-2 right-10 z-30 h-[42%] w-[42%] rotate-[-3deg] overflow-hidden rounded-card border-4 border-white shadow-soft">
                <Image
                  src="/images/baby-blanket.jpg"
                  alt="A cozy handmade baby blanket"
                  fill
                  sizes="20vw"
                  className="studio-collage-photo object-cover"
                  style={{ animationDelay: "240ms" }}
                />
              </div>
            </div>

            <div className="max-w-md lg:max-w-lg lg:py-8 lg:pl-6">
              {/* Animated pebble logo (Phase 9) on cream, with the faint
                  scattered-logo pattern behind it. */}
              <PebbleLogo
                surface="cream"
                className="mb-6 h-40 w-full max-w-xs rounded-card lg:h-44"
                pebbleClassName="h-[82%]"
                patternScale={0.7}
              />
              <p className="type-eyebrow text-burgundy">Join the Circle</p>
              <h2 className="type-h2 mt-3 text-brown">Letters from our Studio</h2>
              <p className="type-body mt-3 text-stone">
                New pieces, knitting stories, and seasonal inspiration,
                delivered gently to your inbox.
              </p>
              <div className="mt-6">
                <NewsletterForm />
              </div>
              <p className="type-caption mt-4 text-stone">
                No spam, ever. Unsubscribe anytime.
              </p>
            </div>
          </div>
        </ScrollReveal>
      </section>

      {/* ══════════════════════════════════════════════
          MARQUEE STRIP — just above the footer (desktop)
      ══════════════════════════════════════════════ */}
      <section className="hidden lg:block bg-burgundy overflow-hidden py-3.5">
        <div className="flex whitespace-nowrap">
          <div className="flex gap-10 animate-marquee shrink-0">
            {marqueeDouble.map((item, i) => (
              <span
                key={i}
                className="inline-flex items-center gap-2 text-cream text-sm font-body font-semibold tracking-widest px-4"
              >
                <span aria-hidden="true">{item.icon === "star" ? "✦" : "◆"}</span>
                {item.text}
              </span>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
