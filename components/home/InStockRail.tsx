"use client";

import { useCurrency } from "@/lib/currency/CurrencyContext";
import { useLikes } from "@/lib/likes-client";
import FlatProductCard from "./FlatProductCard";
import HomeSectionHeader from "./HomeSectionHeader";

export interface RailProduct {
  id: string;
  name: string;
  image: string;
  /** What the customer pays (the sale price when there is one). */
  price: number;
  /** The crossed-out price, when on sale. */
  wasPrice: number | null;
  stockQuantity: number;
}

/**
 * "In stock now" (option D, 2026-12-26): what can be bought today. Phones and
 * tablets: a row that scrolls sideways. From lg: one row of five. Each card
 * is a link to the product, with a like heart on the photo (one like per
 * device, docs/DESIGN.md "Likes").
 */
export default function InStockRail({
  products,
  initialLikes,
}: {
  products: RailProduct[];
  initialLikes: Record<string, number>;
}) {
  const { formatAmount } = useCurrency();
  const likes = useLikes(initialLikes);

  if (products.length === 0) return null;

  return (
    <section aria-labelledby="instock-heading" className="pt-8 lg:pt-[72px]">
      <HomeSectionHeader id="instock-heading" title="In stock now" href="/products" />
      <ul className="flex snap-x gap-2 overflow-x-auto scroll-px-4 px-4 [scrollbar-width:none] md:gap-3 lg:grid lg:grid-cols-5 lg:gap-4 lg:overflow-visible lg:px-8">
        {products.map((p, i) => {
          const liked = likes.isLiked("product", p.id);
          const count = likes.count("product", p.id);
          return (
            <li key={p.id} className={`w-[41vw] max-w-[200px] shrink-0 snap-start md:w-[200px] lg:w-auto lg:max-w-none ${i >= 5 ? "lg:hidden" : ""}`}>
              <FlatProductCard
                href={`/products/${p.id}`}
                name={p.name}
                image={p.image}
                price={formatAmount(p.price)}
                wasPrice={p.wasPrice ? formatAmount(p.wasPrice) : undefined}
                note={p.stockQuantity <= 2 ? `Only ${p.stockQuantity} left` : undefined}
                sizes="(min-width: 1024px) 20vw, 200px"
                action={
                  <button
                    type="button"
                    onClick={() => likes.toggle("product", p.id)}
                    aria-pressed={liked}
                    aria-label={`${liked ? "Unlike" : "Like"} ${p.name}${count ? `, ${count} ${count === 1 ? "like" : "likes"}` : ""}`}
                    className="focus-ring grid h-11 w-11 place-items-center rounded-full"
                    style={{ touchAction: "manipulation" }}
                  >
                    <span className="grid h-8 w-8 place-items-center rounded-full bg-white text-brown lg:h-9 lg:w-9">
                      <svg aria-hidden="true" viewBox="0 0 24 24" className={`h-4 w-4 ${liked ? "fill-burgundy text-burgundy" : "fill-none"}`} stroke="currentColor" strokeWidth={2} strokeLinejoin="round">
                        <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />
                      </svg>
                    </span>
                  </button>
                }
              />
            </li>
          );
        })}
      </ul>
    </section>
  );
}
