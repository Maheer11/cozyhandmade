import Image from "next/image";
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "./cn";
import PriceTag from "./PriceTag";

/**
 * The WHOLE card is the link: no per-card "Choose options" / "Add to bag"
 * buttons. 4:5 image, radius 24. The price sits in a frosted capsule on the
 * photo's bottom-right corner; the name (DM Sans 14) sits below, wrapping to
 * two lines then truncating. Presentational: callers pass the formatted price and any badges,
 * so stock and currency logic stays where it already lives.
 */
export default function ProductCard({
  href,
  name,
  image,
  price,
  wasPrice,
  badges,
  soldOut = false,
  sizes = "(max-width: 767px) 50vw, (max-width: 1023px) 33vw, 25vw",
  priority = false,
  hoverImage,
  linkProps,
  className,
}: {
  href: string;
  name: string;
  image: string;
  /** Already formatted, e.g. "€55.00". */
  price: ReactNode;
  wasPrice?: ReactNode;
  /** Top-left of the image, e.g. <Badge variant="lowStock">. */
  badges?: ReactNode;
  soldOut?: boolean;
  sizes?: string;
  priority?: boolean;
  /** Second photo cross-faded in while `shown` (Featured Pieces' lifestyle shot). */
  hoverImage?: { src: string; shown: boolean };
  /** Extra handlers for the link, e.g. the touch/hover handlers driving hoverImage. */
  linkProps?: Omit<ComponentProps<typeof Link>, "href" | "className" | "style" | "children">;
  className?: string;
}) {
  const swapped = hoverImage?.shown ?? false;

  return (
    <Link
      href={href}
      {...linkProps}
      className={cn("focus-ring group block rounded-card", className)}
      style={{ touchAction: "manipulation" }}
    >
      <div className="relative aspect-[4/5] overflow-hidden rounded-card bg-peach/40">
        <Image
          src={image}
          alt=""
          fill
          sizes={sizes}
          priority={priority}
          className={cn(
            "object-cover transition-[transform,opacity] duration-500 group-hover:scale-[1.03] motion-reduce:transition-none",
            soldOut && "opacity-70",
            swapped && "opacity-0",
          )}
        />
        {hoverImage && (
          <Image
            src={hoverImage.src}
            alt=""
            fill
            sizes={sizes}
            loading="lazy"
            className={cn(
              "object-cover transition-opacity duration-500 motion-reduce:transition-none",
              swapped ? "opacity-100" : "opacity-0",
            )}
          />
        )}
        {badges && <div className="absolute left-3 top-3 flex flex-col items-start gap-1.5">{badges}</div>}

        {/* Frosted price capsule pinned to the photo's bottom-right corner.
            Hidden from screen readers: the price is read after the name below,
            so the link reads "name, price" in that order. */}
        <span aria-hidden="true" className="absolute bottom-3 right-3 max-w-[calc(100%-1.5rem)]">
          <PriceTag price={price} wasPrice={wasPrice} variant="glass" />
        </span>
      </div>

      <h3 className="mt-2.5 line-clamp-2 wrap-break-word px-1 font-body text-sm font-normal leading-5 text-brown">
        {name}
        <span className="sr-only">
          , {price}
          {wasPrice && <>, was {wasPrice}</>}
        </span>
      </h3>
    </Link>
  );
}
