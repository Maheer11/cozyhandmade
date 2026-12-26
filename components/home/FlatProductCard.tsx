import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/components/ui/cn";

/**
 * Product card for the "fashion shop" homepage (option D, 2026-12-26): a
 * square-cornered 4:5 photo, the name, the price. The whole card is one link
 * (docs/DESIGN.md §4). `action` (e.g. a like button) sits on the photo's top
 * right as a sibling of the link, because a button can't go inside a link.
 */
export default function FlatProductCard({
  href,
  name,
  image,
  price,
  wasPrice,
  note,
  soldOut = false,
  sizes,
  action,
  className,
}: {
  href: string;
  name: string;
  image: string;
  price: string;
  wasPrice?: string;
  /** Small line under the price, e.g. "Only 2 left". */
  note?: string;
  soldOut?: boolean;
  sizes: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("relative", className)}>
      <Link href={href} className="focus-ring group block font-body text-brown">
        <span className="relative block aspect-[4/5] overflow-hidden bg-peach">
          <Image
            src={image}
            alt=""
            fill
            sizes={sizes}
            className={cn(
              "object-cover transition-transform duration-500 group-hover:scale-[1.03] motion-reduce:transition-none motion-reduce:group-hover:scale-100",
              soldOut && "opacity-60",
            )}
          />
        </span>
        <span className="mt-2 line-clamp-2 block text-[13px] leading-[18px] group-hover:underline lg:mt-2.5 lg:text-sm lg:leading-5">
          {name}
        </span>
        <span className="mt-1 flex items-baseline gap-2 text-sm font-semibold lg:text-[15px]">
          {soldOut ? (
            <span className="font-medium text-stone">Sold out</span>
          ) : (
            <>
              <span>{price}</span>
              {wasPrice && (
                <s className="text-[13px] font-normal text-stone">
                  <span className="sr-only">was </span>
                  {wasPrice}
                </s>
              )}
            </>
          )}
        </span>
        {note && !soldOut && <span className="mt-0.5 block text-xs font-medium text-burgundy">{note}</span>}
      </Link>
      {action && <div className="absolute right-1 top-1">{action}</div>}
    </div>
  );
}
