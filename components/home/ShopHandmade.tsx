"use client";

// "Shop handmade" (chosen design F1, phones and tablets): ready-made pieces
// with their price and a like heart. The products are the ones picked in
// /admin/hero (falling back to the newest in stock), passed in by app/page.

import Image from "next/image";
import Link from "next/link";
import { useCurrency } from "@/lib/currency/CurrencyContext";
import { useLikes } from "@/lib/likes-client";

export interface ShopHandmadeItem {
  id: string;
  name: string;
  image: string;
  price: number;
}

export default function ShopHandmade({
  items,
  initialLikes,
}: {
  items: ShopHandmadeItem[];
  initialLikes: Record<string, number>;
}) {
  const { formatAmount } = useCurrency();
  const likes = useLikes(initialLikes);
  if (items.length === 0) return null;

  return (
    <section aria-labelledby="shop-handmade-heading" className="pb-7 pt-7">
      <div className="mb-2 flex items-center justify-between">
        <h2 id="shop-handmade-heading" className="font-heading text-base font-medium leading-[22px] text-brown md:text-xl md:leading-7">
          Shop handmade
        </h2>
        <Link href="/products" className="focus-ring inline-flex min-h-11 items-center rounded-xl font-body text-[13px] text-burgundy hover:text-burgundy-dark">
          View all
        </Link>
      </div>
      <ul className="grid grid-cols-2 gap-3 md:gap-5">
        {items.map((p) => {
          const liked = likes.isLiked("product", p.id);
          const count = likes.count("product", p.id);
          return (
            <li key={p.id} className="relative">
              <Link href={`/products/${p.id}`} className="focus-ring block rounded-xl font-body text-[13px] leading-[18px] text-brown">
                <span className="relative block h-[190px] overflow-hidden rounded-xl bg-peach md:h-[300px]">
                  <Image src={p.image} alt="" fill sizes="50vw" className="object-cover" />
                </span>
                <span className="mt-2 block pr-10">{p.name}</span>
                <span className="block font-medium text-burgundy">{formatAmount(p.price)}</span>
              </Link>
              {/* A sibling of the link: a button can't sit inside a link. */}
              <button
                type="button"
                onClick={() => likes.toggle("product", p.id)}
                aria-pressed={liked}
                aria-label={`${liked ? "Unlike" : "Like"} ${p.name}${count ? `, ${count} ${count === 1 ? "like" : "likes"}` : ""}`}
                className="focus-ring absolute -bottom-1 -right-1.5 grid h-11 w-11 place-items-center rounded-xl text-burgundy"
                style={{ touchAction: "manipulation" }}
              >
                <svg aria-hidden="true" viewBox="0 0 24 24" className={`h-5 w-5 ${liked ? "fill-burgundy" : "fill-none"}`} stroke="currentColor" strokeWidth={1.8} strokeLinejoin="round">
                  <path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0112 7.2a4.3 4.3 0 017.5 2.6C19.5 15.4 12 20 12 20z" />
                </svg>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
