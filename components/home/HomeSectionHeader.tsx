import Link from "next/link";
import { cn } from "@/components/ui/cn";

/**
 * Section heading for the "fashion shop" homepage (option D, 2026-12-26):
 * a caps H2 on the left and a plain underlined link on the right.
 */
export default function HomeSectionHeader({
  id,
  title,
  href,
  linkLabel = "View all",
  className,
}: {
  id: string;
  title: string;
  href?: string;
  linkLabel?: string;
  className?: string;
}) {
  return (
    <div className={cn("flex items-baseline justify-between gap-4 px-4 pb-3.5 lg:px-8 lg:pb-5", className)}>
      <h2 id={id} className="font-heading text-lg font-semibold uppercase tracking-[0.02em] text-brown lg:text-2xl">
        {title}
      </h2>
      {href && (
        <Link
          href={href}
          className="focus-ring -my-3 inline-flex min-h-11 shrink-0 items-center font-body text-[13px] font-medium text-brown underline underline-offset-4 hover:text-burgundy lg:text-sm"
        >
          {linkLabel}
        </Link>
      )}
    </div>
  );
}
