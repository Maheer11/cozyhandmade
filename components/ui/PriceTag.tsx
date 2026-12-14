import type { ReactNode } from "react";
import { cn } from "./cn";

/**
 * The price capsule: the price people pay, and the original price struck
 * through beside it when there is a sale. Callers pass prices already
 * formatted (formatAmount), so currency logic stays put.
 *
 * - "glass": iOS-style frosted capsule that sits on a photo (product cards).
 *            85% white under the blur keeps brown text above 4.5:1 on any photo.
 * - "pill":  solid peach capsule for cream/white backgrounds (product page,
 *            showcase, search results, bag).
 * In both, the was-price stays brown: stone fails contrast on peach and glass.
 */
const sizes = {
  sm: { price: "text-sm leading-5", was: "text-xs leading-4" },
  md: { price: "text-base leading-6", was: "text-sm leading-5" },
} as const;

const variants = {
  glass: "bg-white/85 shadow-soft ring-1 ring-white/60 backdrop-blur-md backdrop-saturate-150",
  pill: "bg-peach",
} as const;

export default function PriceTag({
  price,
  wasPrice,
  variant = "pill",
  size = "sm",
  className,
}: {
  price: ReactNode;
  wasPrice?: ReactNode;
  variant?: keyof typeof variants;
  size?: keyof typeof sizes;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-baseline gap-x-1.5 rounded-pill px-3 py-1 font-body tabular-nums text-brown",
        variants[variant],
        className,
      )}
    >
      <span className={cn("whitespace-nowrap font-semibold", sizes[size].price)}>{price}</span>
      {wasPrice && (
        <span className={cn("whitespace-nowrap font-normal line-through", sizes[size].was)}>
          <span className="sr-only">Was </span>
          {wasPrice}
        </span>
      )}
    </span>
  );
}
