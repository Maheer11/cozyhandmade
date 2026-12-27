import Link from "next/link";
import { SOMETHING_ELSE_SLUG, type CustomPiece } from "@/config/custom-pieces";
import { PieceImage } from "@/components/custom-order/ui";
import HomeSectionHeader from "./HomeSectionHeader";

/**
 * "Made for you" (option D, 2026-12-26): the first four custom pieces from
 * /admin/custom-pieces. Desktop only (lg+): the owner took it off phones and
 * tablets on 2026-12-26. Flat tiles with caps names (two across on phones,
 * four from md), then "Something else in mind?". Each opens that piece's
 * custom order; "All pieces" goes to /custom-order.
 */
export default function MadeForYou({ pieces }: { pieces: CustomPiece[] }) {
  const shown = pieces.slice(0, 4);

  return (
    <section id="made-for-you" aria-labelledby="made-for-you-heading" className="hidden scroll-mt-24 lg:block lg:pt-20">
      <HomeSectionHeader id="made-for-you-heading" title="Made for you" href="/custom-order" linkLabel="All pieces" />
      {shown.length > 0 && (
        <ul className="grid grid-cols-2 gap-0.5 md:grid-cols-4">
          {shown.map((p) => (
            <li key={p.slug}>
              <Link href={`/custom-order/${p.slug}`} className="focus-ring group block text-brown">
                <PieceImage image={p.image} alt="" sizes="(min-width: 768px) 25vw, 50vw" className="aspect-[4/5]" />
                <span className="block px-4 pb-3.5 pt-2.5 font-body text-[13px] font-semibold uppercase tracking-[0.08em] group-hover:underline lg:px-8 lg:pt-3.5 lg:text-sm">
                  {p.name}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <div className="px-4 lg:px-8">
        <Link
          href={`/custom-order/${SOMETHING_ELSE_SLUG}`}
          className="focus-ring group mt-2 flex min-h-16 flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-brown py-3 font-body text-brown lg:mt-5 lg:min-h-[72px]"
        >
          <span className="text-sm font-semibold lg:text-base">Something else in mind?</span>
          <span className="text-[13px] font-medium text-burgundy group-hover:underline lg:text-base">
            Tell us your idea <span aria-hidden="true">→</span>
          </span>
        </Link>
      </div>
    </section>
  );
}
