import Image from "next/image";
import Link from "next/link";
import type { Category } from "@/lib/products";
import { cn } from "@/components/ui/cn";
import HomeSectionHeader from "./HomeSectionHeader";

/**
 * Her categories from Admin → Categories (only ones that hold products,
 * getStockedCategories).
 * Phones (owner's request, 2026-12-26): no photos and no visible heading, just
 * a box per category that is the link itself, then "Shop all". With an even
 * number of categories "Shop all" runs full width, so there is never a gap.
 * From md: "Shop by category", flat photo tiles edge to edge in one row (up to
 * four across) with a caps name under each.
 */
const MD_COLS = ["", "md:grid-cols-1", "md:grid-cols-2", "md:grid-cols-3", "md:grid-cols-4"];

const BOX =
  "focus-ring flex min-h-16 items-center justify-between gap-2 rounded-[4px] px-4 py-3 font-body text-[13px] font-semibold uppercase leading-[18px] tracking-[0.08em] transition-colors duration-150";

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
    <>
      <nav aria-label="Shop by category" className="px-4 pt-6 md:hidden">
        <ul className="grid grid-cols-2 gap-2">
          {categories.map((category) => (
            <li key={category.id} className="grid">
              <Link
                href={`/products?category=${encodeURIComponent(category.id)}`}
                className={cn(BOX, "border border-line bg-white text-brown active:bg-peach")}
              >
                <span className="min-w-0 [overflow-wrap:anywhere]">{category.name}</span>
                <span className="text-burgundy"><BoxArrow /></span>
              </Link>
            </li>
          ))}
          <li className={cn("grid", evenCount && "col-span-2")}>
            <Link href="/products" className={cn(BOX, "bg-brown text-milk")}>
              Shop all
              <BoxArrow />
            </Link>
          </li>
        </ul>
      </nav>

      <section aria-labelledby="categories-heading" className="hidden pt-8 md:block lg:pt-16">
        <HomeSectionHeader id="categories-heading" title="Shop by category" href="/products" />
        <ul className={cn("grid gap-0.5", MD_COLS[Math.min(categories.length, 4)])}>
          {categories.map((category) => (
            <li key={category.id}>
              <Link
                href={`/products?category=${encodeURIComponent(category.id)}`}
                className="focus-ring group block text-brown"
              >
                <span className="relative block h-[clamp(360px,39vw,640px)] overflow-hidden bg-peach">
                  <Image
                    src={category.image}
                    alt=""
                    fill
                    sizes="33vw"
                    className="object-cover transition-transform duration-500 group-hover:scale-[1.03] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
                  />
                </span>
                <span className="block px-4 pb-3.5 pt-2.5 font-body text-[13px] font-semibold uppercase tracking-[0.08em] group-hover:underline lg:px-8 lg:pt-3.5 lg:text-[15px]">
                  {category.name}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
