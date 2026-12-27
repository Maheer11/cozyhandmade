import Link from "next/link";
import type { MouseEvent } from "react";
import { cn } from "@/components/ui/cn";

// "Make custom order" (owner's pick, 2026-12-26: "circle on the top corner").
// A rectangle with the words, and a round arrow badge sitting on its top-right
// corner. The badge is drawn with a ring in the colour of the block behind it,
// so it looks cut out of the corner.
//
//   tone "cream":  burgundy rectangle, milk text, brown circle (page surface)
//   tone "orange": milk rectangle, brown text, burgundy circle (hero block).
//                  Never a burgundy rectangle on orange (docs/DESIGN.md §2).
//
// The whole thing is one link; the badge is decoration (aria-hidden).

const TONES = {
  cream: {
    button: "bg-burgundy text-milk hover:bg-burgundy-dark",
    badge: "bg-brown text-milk border-cream",
  },
  orange: {
    button: "bg-milk text-brown hover:bg-white",
    badge: "bg-burgundy text-milk border-orange",
  },
  /** On a white card (the homepage tag). */
  white: {
    button: "bg-burgundy text-milk hover:bg-burgundy-dark",
    badge: "bg-brown text-milk border-white",
  },
} as const;

export default function CustomOrderButton({
  href = "/custom-order",
  label = "Make custom order",
  tone = "cream",
  className,
  onClick,
}: {
  href?: string;
  label?: string;
  tone?: keyof typeof TONES;
  className?: string;
  /** Runs before the link navigates; call e.preventDefault() to stay (e.g. a missing field). */
  onClick?: (e: MouseEvent<HTMLAnchorElement>) => void;
}) {
  const t = TONES[tone];
  return (
    // The right/top margin leaves room for the badge that hangs off the corner.
    <span className={cn("relative mr-3.5 mt-3.5 inline-block lg:mr-4 lg:mt-4", className)}>
      <Link
        href={href}
        onClick={onClick}
        className={cn(
          "focus-ring flex h-14 w-full items-center rounded-[4px] pl-5 pr-16 font-body text-[13px] font-semibold uppercase tracking-[0.1em] transition-colors duration-150 lg:h-[60px] lg:pl-6 lg:text-sm",
          t.button,
        )}
      >
        {label}
      </Link>
      <span
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute -right-3.5 -top-3.5 grid h-12 w-12 place-items-center rounded-full border-[3px] lg:-right-4 lg:-top-4 lg:h-[52px] lg:w-[52px]",
          t.badge,
        )}
      >
        <svg viewBox="0 0 24 24" className="h-[18px] w-[18px] lg:h-5 lg:w-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
          <path d="M7 17L17 7M9 7h8v8" />
        </svg>
      </span>
    </span>
  );
}
