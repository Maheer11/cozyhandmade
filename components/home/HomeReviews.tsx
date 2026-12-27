"use client";

import Image from "next/image";
import { useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { cn } from "@/components/ui/cn";

// Customer reviews, on the homepage only, never the shop page (owner's pick, 2026-12-27: "the pile").
// Real screenshots lie in a loose pile on an orange block. Next / Back, or a
// swipe, moves the top one away and brings up another; it never moves on its
// own. Tapping the top card opens the whole screenshot in a native <dialog>
// (focus moves in, Esc closes, focus comes back).
//
// A blur strip over the top of every screenshot, full size too, hides usernames.

/** A real screenshot a customer sent, managed in /admin/reviews. */
export type Review = {
  screenshot: string;
  platform: "whatsapp" | "instagram";
  customerLabel?: string;
  location?: string;
  date?: string;
};

const PLATFORM_LABEL: Record<Review["platform"], string> = {
  whatsapp: "WhatsApp",
  instagram: "Instagram",
};

/** How each card in the pile lies, from the top one down. */
const PILE = [
  "translate(0px, 0px) rotate(-1.5deg)",
  "translate(9%, 1%) rotate(6deg)",
  "translate(-9%, 2%) rotate(-8deg)",
];
/** Where the top card goes when it leaves. */
const AWAY = "translate(-135%, 4%) rotate(-16deg)";

const SWIPE = 50;

function altFor(r: Review) {
  return r.customerLabel
    ? `Review from ${r.customerLabel} via ${PLATFORM_LABEL[r.platform]}`
    : `Customer review via ${PLATFORM_LABEL[r.platform]}`;
}

function meta(r: Review) {
  return [r.customerLabel, r.location].filter(Boolean).join(" · ");
}

function BlurStrip() {
  return <span aria-hidden="true" className="absolute inset-x-0 top-0 aspect-[25/3] bg-white/15 backdrop-blur-[7px]" />;
}

function RoundButton({ label, dir, dark, onClick }: { label: string; dir: "left" | "right"; dark?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className={cn(
        "focus-ring grid h-[52px] w-[52px] place-items-center rounded-full border-[1.5px] border-brown transition-colors duration-150",
        dark ? "bg-brown text-milk hover:border-burgundy hover:bg-burgundy" : "text-brown hover:bg-brown hover:text-milk",
      )}
    >
      <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
        <path d={dir === "left" ? "M19 12H5M11 6l-6 6 6 6" : "M5 12h14M13 6l6 6-6 6"} />
      </svg>
    </button>
  );
}

export default function HomeReviews({ reviews }: { reviews: Review[] }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState<Review | null>(null);
  const [top, setTop] = useState(0);
  // How far the top card is being dragged; null when nobody is dragging it.
  const [drag, setDrag] = useState<number | null>(null);
  const start = useRef<{ x: number; id: number } | null>(null);
  // A swipe ends with a click on the card: that one must not open it.
  const swiped = useRef(false);

  const n = reviews.length;
  if (n === 0) return null;
  const go = (dir: 1 | -1) => setTop((t) => (t + dir + n) % n);

  const show = (r: Review) => {
    setOpen(r);
    dialogRef.current?.showModal();
  };

  const onDown = (e: PointerEvent) => {
    swiped.current = false;
    if (n > 1 && e.isPrimary && e.button === 0) start.current = { x: e.clientX, id: e.pointerId };
  };
  const onMove = (e: PointerEvent<HTMLElement>) => {
    if (!start.current || start.current.id !== e.pointerId) return;
    const dx = e.clientX - start.current.x;
    if (drag === null && Math.abs(dx) < 8) return;
    if (drag === null) e.currentTarget.setPointerCapture(e.pointerId);
    swiped.current = true;
    setDrag(dx);
  };
  const onUp = () => {
    if (drag !== null && Math.abs(drag) > SWIPE) go(drag < 0 ? 1 : -1);
    start.current = null;
    setDrag(null);
  };
  const onCancel = () => {
    start.current = null;
    setDrag(null);
  };

  const cardStyle = (depth: number): CSSProperties => {
    // The one that just left (or comes back with Back) waits off to the left.
    // With three or fewer they all stay in the pile.
    if (n > PILE.length && depth === n - 1) return { transform: AWAY, opacity: 0, zIndex: 40 };
    if (depth >= PILE.length) return { transform: PILE[2], opacity: 0, zIndex: 0 };
    if (depth === 0 && drag !== null) {
      return { transform: `translate(${drag}px, 0px) rotate(${-1.5 + drag / 30}deg)`, zIndex: 30, transition: "none" };
    }
    return { transform: PILE[depth], zIndex: 30 - depth * 10 };
  };

  return (
    <section aria-labelledby="reviews-heading" className="mt-12 lg:mt-20 lg:grid lg:grid-cols-2 lg:items-center">
      <div className="px-4 pb-7 lg:px-16 lg:py-12 xl:pl-24">
        <h2 id="reviews-heading" className="text-balance font-heading text-[28px] font-semibold uppercase leading-[34px] text-brown lg:text-[40px] lg:leading-[46px] xl:text-[56px] xl:leading-[62px]">
          Loved by the people who own them
        </h2>
        <p className="mt-2 font-body text-sm leading-[22px] text-brown lg:mt-4 lg:text-base lg:leading-6">
          Real messages from our customers. Tap one to read it.
        </p>
        {n > 1 && (
          <div className="mt-5 flex items-center gap-2.5 lg:mt-8">
            <RoundButton label="Previous review" dir="left" onClick={() => go(-1)} />
            <RoundButton label="Next review" dir="right" dark onClick={() => go(1)} />
            <p aria-live="polite" className="ml-2 font-body text-sm tabular-nums text-brown">
              {top + 1} of {n}
            </p>
          </div>
        )}
        <p className="mt-5 font-body text-xs leading-[18px] text-stone lg:mt-8">
          Shared with permission. Usernames are blurred.
        </p>
      </div>

      <div className="overflow-clip bg-orange py-12 lg:py-20">
        <ul
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onCancel}
          className="relative mx-auto grid w-[min(68vw,270px)] touch-pan-y select-none md:w-[320px] lg:w-[clamp(270px,25vw,350px)]"
        >
          {reviews.map((r, i) => {
            const depth = (i - top + n) % n;
            // Only the pile, the next one up and the one before are loaded.
            const near = depth <= PILE.length || depth === n - 1;
            return (
              <li
                key={`${r.screenshot}-${i}`}
                aria-hidden={depth !== 0}
                inert={depth !== 0}
                style={cardStyle(depth)}
                className="col-start-1 row-start-1 transition-[transform,opacity] duration-[450ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
              >
                <button
                  type="button"
                  aria-label={`Open ${altFor(r).toLowerCase()}`}
                  onClick={() => {
                    if (!swiped.current) show(r);
                  }}
                  className="focus-ring block w-full bg-white p-2.5 pb-0 text-left shadow-[0_12px_28px_rgba(77,24,8,0.32)]"
                >
                  <span className="relative block aspect-[3/4] overflow-hidden bg-cream">
                    {near && (
                      <Image src={r.screenshot} alt="" fill draggable={false} sizes="(min-width: 1024px) 350px, (min-width: 768px) 320px, 270px" className="object-cover object-top" />
                    )}
                    <BlurStrip />
                  </span>
                  <span className="flex min-h-12 items-center justify-between gap-3 px-1 py-2.5 font-body text-[13px] leading-[18px] text-brown">
                    <span className="min-w-0 truncate font-semibold">{meta(r) || "Cozi customer"}</span>
                    <span className="shrink-0 text-stone">{PLATFORM_LABEL[r.platform]}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>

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
            <div className="max-h-[78dvh] overflow-y-auto">
              {/* As wide as the dialog at its own height, so the strip always
                  covers the top of the screenshot itself. */}
              <div className="relative">
                <Image src={open.screenshot} alt={altFor(open)} width={880} height={1564} sizes="440px" className="h-auto w-full" />
                <BlurStrip />
              </div>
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
