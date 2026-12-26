"use client";

import Image from "next/image";
import { useState } from "react";
import { SOMETHING_ELSE_SLUG, type CustomPiece } from "@/config/custom-pieces";
import {
  FOR_WHO,
  NEED_IT,
  TAG_DEFAULTS,
  YARN_COLOURS,
  forWhoChoice,
  type CustomOrderOption,
} from "@/config/custom-order";
import { prefillDraft } from "@/lib/custom-order/draft";
import customOrderArt from "@/public/images/custom-order-bg.png";
import CustomOrderButton from "./CustomOrderButton";
import TagSelect from "./TagSelect";

// Top of the homepage on phones and tablets (below lg; owner's decision,
// 2026-12-26): the "Have it made for you" tag, brought back from the first
// tag design (PR #20) and restyled flat. Four selectors read as one sentence:
//
//   "I'd like a [Chunky throw] in [wine red] for [myself] and I need it [any time]."
//
// "Ask for this piece" fills those choices into that piece's custom order
// (lib/custom-order/draft.ts prefillDraft) and opens it, where the customer
// picks a size and delivery. Pieces come from Admin → Custom pieces; the
// colours, people and timings from config/custom-order.ts.
//
// Above the tag, the Cozi artwork sits small and still on a short peach band
// (the owner asked for it calmer and smaller than before).

const SOMETHING_ELSE = "Something else";

type RowKey = "piece" | "colour" | "who" | "time";

export default function CustomOrderTag({ pieces }: { pieces: CustomPiece[] }) {
  const pieceOptions: CustomOrderOption[] = [...pieces.map((p) => ({ value: p.name })), { value: SOMETHING_ELSE }];
  const [choices, setChoices] = useState<Record<RowKey, string>>({
    piece: pieceOptions[0].value,
    ...TAG_DEFAULTS,
  });
  const [openRow, setOpenRow] = useState<RowKey | null>(null);

  const rows: { key: RowKey; label: string; options: readonly CustomOrderOption[]; columns?: 1 | 2 }[] = [
    { key: "piece", label: "I'd like a", options: pieceOptions },
    { key: "colour", label: "in", options: YARN_COLOURS, columns: 2 },
    { key: "who", label: "for", options: FOR_WHO },
    { key: "time", label: "and I need it", options: NEED_IT },
  ];

  const chosenPiece = pieces.find((p) => p.name === choices.piece) ?? null;
  const slug = chosenPiece?.slug ?? SOMETHING_ELSE_SLUG;

  const savePrefill = () => {
    prefillDraft(
      slug,
      {
        colours: choices.colour,
        when: NEED_IT.find((n) => n.value === choices.time)?.when ?? "No rush",
        forWhom: forWhoChoice(choices.who),
      },
      !chosenPiece,
    );
  };

  return (
    <section aria-labelledby="custom-tag-heading" className="lg:hidden">
      {/* Short, still band: the whole artwork, small. The bottom of the band
          is where the tag's top overlaps. */}
      <div className="bg-peach pb-[76px] pt-4">
        <Image
          src={customOrderArt}
          alt=""
          preload
          sizes="196px"
          className="mx-auto block h-28 w-auto"
        />
      </div>

      <div className="relative -mt-[60px] px-4">
        <div className="relative mx-auto max-w-120">
          {/* The tag's shape is its own layer, so an open list is never
              clipped by the cut corners. */}
          <div aria-hidden="true" className="absolute inset-0 drop-shadow-[0_8px_20px_rgba(77,24,8,0.14)]">
            <div className="h-full bg-white [clip-path:polygon(36px_0,calc(100%-36px)_0,100%_36px,100%_100%,0_100%,0_36px)]" />
          </div>

          <div className="relative px-5 pb-6 pt-5">
            {/* The tag's ring hole. */}
            <div aria-hidden="true" className="mx-auto mb-2.5 h-4 w-4 rounded-full border-4 border-[#C98A4B] bg-brown" />
            <h1 id="custom-tag-heading" className="text-center font-heading text-[22px] font-semibold leading-7 text-brown">
              Have it made for you
            </h1>

            <div className="mt-4 flex flex-col gap-2">
              {rows.map((row) => (
                <TagSelect
                  key={row.key}
                  label={row.label}
                  options={row.options}
                  value={choices[row.key]}
                  columns={row.columns ?? 1}
                  open={openRow === row.key}
                  onOpenChange={(open) => setOpenRow((current) => (open ? row.key : current === row.key ? null : current))}
                  onChange={(value) => setChoices((c) => ({ ...c, [row.key]: value }))}
                />
              ))}
            </div>

            <CustomOrderButton
              tone="white"
              label="Ask for this piece"
              href={`/custom-order/${slug}`}
              onClick={savePrefill}
              className="mt-7 w-[calc(100%-14px)]"
            />
            <p className="mt-3 text-balance text-center font-body text-[13px] leading-5 text-stone">
              {chosenPiece
                ? "Next, pick a size and how it reaches you."
                : "Next, tell us your idea and where to reply."}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
