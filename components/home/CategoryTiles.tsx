import Link from "next/link";
import type { Category } from "@/lib/products";
import { cn } from "@/components/ui/cn";

/**
 * Her categories from Admin → Categories (only ones that hold products,
 * getStockedCategories).
 * No photos and no visible heading (owner's request, 2026-12-26; every screen
 * size): just a box per category that is the link itself, then "Shop all".
 * Phones: two across; with an even number of categories "Shop all" runs full
 * width, so there is never a gap. From md: a row of equal boxes that fills the
 * width, and wraps when there are many.
 */
const BOX =
  "focus-ring flex min-h-16 items-center justify-between gap-2 rounded-[4px] px-4 py-3 font-body text-[13px] font-semibold uppercase leading-[18px] tracking-[0.08em] transition-colors duration-150 lg:min-h-20 lg:px-6 lg:text-[15px]";
const ITEM = "grid md:min-w-0 md:flex-1 md:basis-[200px]";

function BoxArrow() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}

export default function CategoryTiles({ categories }: { categories: Category[] }) {
  if (categories.length === 0) return null;
  const evenCount = categories.length % 2 === 0;

  return (
    <nav aria-label="Shop by category" className="px-4 pt-6 lg:px-8 lg:pt-8">
      <ul className="grid grid-cols-2 gap-2 md:flex md:flex-wrap lg:gap-3">
        {categories.map((category) => (
          <li key={category.id} className={ITEM}>
            <Link
              href={`/products?category=${encodeURIComponent(category.id)}`}
              className={cn(BOX, "border border-line bg-white text-brown hover:border-brown active:bg-peach")}
            >
              <span className="min-w-0 [overflow-wrap:anywhere]">{category.name}</span>
              <span className="text-burgundy"><BoxArrow /></span>
            </Link>
          </li>
        ))}
        <li className={cn(ITEM, evenCount && "col-span-2")}>
          <Link href="/products" className={cn(BOX, "bg-brown text-milk hover:bg-burgundy")}>
            Shop all
            <BoxArrow />
          </Link>
        </li>
      </ul>
    </nav>
  );
}
