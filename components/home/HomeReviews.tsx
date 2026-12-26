"use client";

import Image from "next/image";
import { useRef, useState } from "react";
import type { Review } from "@/components/SocialProofSection";

// "Real reviews" on the homepage (owner's request, 2026-12-26: a more
// structured design than the screenshot cards). One tidy row of same-size
// cards: the screenshot cropped to 3:4 from the top, the platform on the
// card, who and when underneath. Sideways scroll on every width; from lg,
// arrow buttons as well. Tapping a card opens the full screenshot in a
// native <dialog> (focus moves in, Esc closes, focus comes back).
//
// The blur strip over the top of each card hides usernames, as before.

const PLATFORM_LABEL: Record<Review["platform"], string> = {
  whatsapp: "WhatsApp",
  instagram: "Instagram",
};

function altFor(r: Review) {
  return r.customerLabel
    ? `Review from ${r.customerLabel} via ${PLATFORM_LABEL[r.platform]}`
    : `Customer review via ${PLATFORM_LABEL[r.platform]}`;
}

function meta(r: Review) {
  return [r.customerLabel, r.location].filter(Boolean).join(" · ");
}

function Arrow({ dir }: { dir: "left" | "right" }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d={dir === "left" ? "M15 6l-6 6 6 6" : "M9 6l6 6-6 6"} />
    </svg>
  );
}

export default function HomeReviews({ reviews }: { reviews: Review[] }) {
  const railRef = useRef<HTMLUListElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState<Review | null>(null);

  if (reviews.length === 0) return null;

  const scroll = (dir: 1 | -1) => {
    const rail = railRef.current;
    if (!rail) return;
    rail.scrollBy({ left: dir * rail.clientWidth * 0.8, behavior: "smooth" });
  };

  const show = (r: Review) => {
    setOpen(r);
    dialogRef.current?.showModal();
  };

  return (
    <section aria-labelledby="reviews-heading" className="pt-10 lg:pt-20">
      <div className="flex items-end justify-between">
        <div className="min-w-0 flex-1">
          <h2 id="reviews-heading" className="px-4 font-heading text-lg font-semibold uppercase tracking-[0.02em] text-brown lg:px-8 lg:text-2xl">
            Real reviews
          </h2>
          <p className="px-4 pb-3.5 pt-1 font-body text-[13px] leading-5 text-stone lg:px-8 lg:pb-5 lg:text-sm">
            {reviews.length} {reviews.length === 1 ? "message" : "messages"} from customers on WhatsApp and Instagram
          </p>
        </div>
        <div className="hidden shrink-0 gap-2 pb-5 pr-8 lg:flex">
          <button type="button" onClick={() => scroll(-1)} aria-label="Previous reviews" className="focus-ring grid h-11 w-11 place-items-center border border-brown text-brown hover:bg-brown hover:text-milk">
            <Arrow dir="left" />
          </button>
          <button type="button" onClick={() => scroll(1)} aria-label="Next reviews" className="focus-ring grid h-11 w-11 place-items-center border border-brown text-brown hover:bg-brown hover:text-milk">
            <Arrow dir="right" />
          </button>
        </div>
      </div>

      <ul
        ref={railRef}
        className="flex snap-x snap-mandatory gap-2 overflow-x-auto scroll-px-4 px-4 [scrollbar-width:none] md:gap-3 lg:scroll-px-8 lg:gap-4 lg:px-8"
      >
        {reviews.map((r, i) => (
          <li key={`${r.screenshot}-${i}`} className="w-[62vw] max-w-[260px] shrink-0 snap-start md:w-[240px] lg:w-[calc((100%-4rem)/4.4)] lg:max-w-[320px]">
            <button type="button" onClick={() => show(r)} className="focus-ring group block w-full text-left" aria-label={`Open ${altFor(r).toLowerCase()}`}>
              <span className="relative block aspect-[3/4] overflow-hidden border border-line bg-white">
                <Image src={r.screenshot} alt="" fill sizes="(min-width: 1024px) 300px, 62vw" className="object-cover object-top" />
                {/* Hides usernames at the top of the screenshot. */}
                <span aria-hidden="true" className="absolute inset-x-0 top-0 h-9 bg-white/15 backdrop-blur-[7px]" />
                <span className="absolute bottom-2 left-2 bg-brown px-2 py-1 font-body text-[11px] font-semibold uppercase tracking-[0.08em] text-milk">
                  {PLATFORM_LABEL[r.platform]}
                </span>
              </span>
              {(meta(r) || r.date) && (
                <span className="mt-2 block font-body text-[13px] leading-[18px] text-brown">
                  {meta(r) && <span className="block truncate font-medium">{meta(r)}</span>}
                  {r.date && <span className="block text-xs text-stone">{r.date}</span>}
                </span>
              )}
            </button>
          </li>
        ))}
      </ul>

      <p className="px-4 pt-4 font-body text-xs text-stone lg:px-8">
        Real screenshots, shared with permission. Usernames are blurred.
      </p>

      <dialog
        ref={dialogRef}
        aria-label={open ? altFor(open) : "Review"}
        onClose={() => setOpen(null)}
        onClick={(e) => {
          // A click on the dark backdrop (the dialog element itself) closes it.
          if (e.target === e.currentTarget) dialogRef.current?.close();
        }}
        className="m-auto w-[min(92vw,440px)] bg-cream p-0 backdrop:bg-brown/70"
      >
        {open && (
          <div>
            <div className="relative aspect-[9/14] max-h-[78dvh] w-full bg-black">
              <Image src={open.screenshot} alt={altFor(open)} fill sizes="440px" className="object-contain" />
            </div>
            <div className="flex items-center justify-between gap-3 px-4 py-3">
              <p className="min-w-0 truncate font-body text-[13px] text-brown">
                {[PLATFORM_LABEL[open.platform], meta(open), open.date].filter(Boolean).join(" · ")}
              </p>
              <button
                type="button"
                autoFocus
                onClick={() => dialogRef.current?.close()}
                className="focus-ring min-h-11 shrink-0 px-3 font-body text-[13px] font-semibold uppercase tracking-[0.08em] text-brown underline underline-offset-4"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </dialog>
    </section>
  );
}
