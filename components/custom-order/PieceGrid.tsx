"use client";

// "What shall we make for you?": tabs, the grid of pieces, and the
// "Something else in mind?" card (chosen design F1). Each tile is a link to
// /custom-order/<slug>. Used on the homepage (phones and tablets) and on
// /custom-order (every width). The pieces come from /admin/custom-pieces
// (lib/custom-pieces.ts); a tab only shows when it has at least one piece.

import Link from "next/link";
import { useState } from "react";
import {
  CUSTOM_PIECE_TABS,
  SOMETHING_ELSE_SLUG,
  type CustomPiece,
  type CustomPieceTab,
} from "@/config/custom-pieces";
import { cn } from "@/components/ui/cn";
import { ArrowRight, PieceImage, choiceClass } from "./ui";

type Tab = "All" | CustomPieceTab;

export default function PieceGrid({
  pieces,
  headingLevel = "h2",
  headingId = "custom-pieces-heading",
  title = "What shall we make for you?",
  className,
}: {
  pieces: CustomPiece[];
  headingLevel?: "h1" | "h2";
  headingId?: string;
  title?: string;
  className?: string;
}) {
  const [tab, setTab] = useState<Tab>("All");
  const tabs: Tab[] = ["All", ...CUSTOM_PIECE_TABS.filter((t) => pieces.some((p) => p.tab === t))];
  const items = pieces.filter((p) => tab === "All" || p.tab === tab);
  const Heading = headingLevel;

  return (
    <section id="custom-pieces" aria-labelledby={headingId} className={cn("scroll-mt-24", className)}>
      <Heading id={headingId} className="font-heading text-base font-medium leading-[22px] text-brown md:text-xl md:leading-7">
        {title}
      </Heading>

      {/* Filter tabs: a sideways-scrolling row on narrow phones. */}
      <div
        role="group"
        aria-label="Filter pieces"
        className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] md:mx-0 md:px-0"
      >
        {tabs.map((t) => (
          <button
            key={t}
            type="button"
            aria-pressed={tab === t}
            onClick={() => setTab(t)}
            className={cn(choiceClass(tab === t), "shrink-0 px-[13px]")}
          >
            {t}
          </button>
        ))}
      </div>

      <ul className="mt-3.5 grid grid-cols-2 gap-x-3 gap-y-4 md:grid-cols-3 lg:grid-cols-4 lg:gap-x-5 lg:gap-y-6">
        {items.map((p) => (
          <li key={p.slug}>
            <Link
              href={`/custom-order/${p.slug}`}
              className="focus-ring group block rounded-xl font-body text-[13px] leading-[18px] text-brown"
            >
              <PieceImage
                image={p.image}
                alt=""
                sizes="(min-width: 1024px) 280px, (min-width: 768px) 33vw, 50vw"
                className="h-[190px] rounded-xl md:h-[240px]"
              />
              <span className="mt-2 block group-hover:underline">{p.name}</span>
            </Link>
          </li>
        ))}
      </ul>

      <Link
        href={`/custom-order/${SOMETHING_ELSE_SLUG}`}
        className="focus-ring mt-4 flex min-h-16 items-center justify-between gap-3 rounded-xl bg-peach px-4 py-2.5 font-body text-brown hover:bg-[#F3CFB0]"
      >
        <span>
          <span className="block text-[13px] font-medium leading-[19px]">Something else in mind?</span>
          <span className="block text-xs leading-[18px]">Tell us your idea</span>
        </span>
        <ArrowRight />
      </Link>
    </section>
  );
}
