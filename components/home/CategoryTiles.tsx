import Image from "next/image";
import Link from "next/link";
import type { Category } from "@/lib/products";
import { cn } from "@/components/ui/cn";
import HomeSectionHeader from "./HomeSectionHeader";

/**
 * "Shop by category" (option D, 2026-12-26): her categories from
 * Admin → Categories (only ones that hold products, getStockedCategories),
 * as flat photo tiles edge to edge with a caps name under each.
 * Phones: two columns; with an odd count the first tile runs full width so
 * the grid never ends on a gap. From md: one row (up to four across).
 */
const MD_COLS = ["", "md:grid-cols-1", "md:grid-cols-2", "md:grid-cols-3", "md:grid-cols-4"];

export default function CategoryTiles({ categories }: { categories: Category[] }) {
  if (categories.length === 0) return null;
  const oddCount = categories.length % 2 === 1;

  return (
    <section aria-labelledby="categories-heading" className="pt-8 lg:pt-16">
      <HomeSectionHeader id="categories-heading" title="Shop by category" href="/products" />
      <ul className={cn("grid grid-cols-2 gap-0.5", MD_COLS[Math.min(categories.length, 4)])}>
        {categories.map((category, i) => {
          const wide = oddCount && i === 0;
          return (
            <li key={category.id} className={cn(wide && "col-span-2 md:col-span-1")}>
              <Link
                href={`/products?category=${encodeURIComponent(category.id)}`}
                className="focus-ring group block text-brown"
              >
                <span
                  className={cn(
                    "relative block overflow-hidden bg-peach md:aspect-auto md:h-[clamp(360px,39vw,640px)]",
                    wide ? "aspect-[4/3]" : "aspect-[4/5]",
                  )}
                >
                  <Image
                    src={category.image}
                    alt=""
                    fill
                    sizes={wide ? "(min-width: 768px) 33vw, 100vw" : "(min-width: 768px) 33vw, 50vw"}
                    className="object-cover transition-transform duration-500 group-hover:scale-[1.03] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
                  />
                </span>
                <span className="block px-4 pb-3.5 pt-2.5 font-body text-[13px] font-semibold uppercase tracking-[0.08em] group-hover:underline lg:px-8 lg:pt-3.5 lg:text-[15px]">
                  {category.name}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
