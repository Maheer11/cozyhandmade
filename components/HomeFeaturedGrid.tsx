"use client";

import { useCurrency } from "@/lib/currency/CurrencyContext";
import { itemHref, type FeaturedPieceCardData } from "@/components/FeaturedPiecesSection";
import FlatProductCard from "@/components/home/FlatProductCard";
import HomeSectionHeader from "@/components/home/HomeSectionHeader";

/**
 * The homepage "Featured pieces" grid: the admin-curated `show_on_homepage`
 * items (2 columns on phones, 3 from md, 4 from lg), in the flat "fashion
 * shop" card style (option D, 2026-12-26). Every card is one link to the
 * piece's page. Sold-out pieces keep their place but say "Sold out".
 *
 * A client component only because formatAmount depends on the visitor's
 * chosen currency; app/page.tsx does the data work and the sold-out ordering.
 */
export default function HomeFeaturedGrid({ items }: { items: FeaturedPieceCardData[] }) {
  const { formatAmount } = useCurrency();

  if (items.length === 0) return null;

  return (
    <section id="featured-pieces" aria-labelledby="featured-heading" className="scroll-mt-20 pt-10 lg:pt-20">
      <HomeSectionHeader id="featured-heading" title="Featured pieces" href="/featured-pieces" />
      <ul className="grid grid-cols-2 gap-x-2 gap-y-6 px-4 md:grid-cols-3 lg:grid-cols-4 lg:gap-x-4 lg:gap-y-10 lg:px-8">
        {items.map((item) => {
          const payPrice = item.discount_price ?? item.price;
          return (
            <li key={`${item.source ?? "featured_piece"}-${item.id}`}>
              <FlatProductCard
                href={itemHref(item)}
                name={item.name}
                image={item.product_image}
                price={formatAmount(payPrice)}
                wasPrice={item.discount_price ? formatAmount(item.price) : undefined}
                soldOut={item.sold_out}
                sizes="(min-width: 1024px) 25vw, (min-width: 768px) 33vw, 50vw"
              />
            </li>
          );
        })}
      </ul>
    </section>
  );
}
