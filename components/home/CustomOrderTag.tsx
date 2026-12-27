"use client";

import Image from "next/image";
import { useEffect, useId, useRef, useState, useSyncExternalStore, type CSSProperties, type MouseEvent } from "react";
import { CUSTOM_REQUEST_LINES, type CustomRequestField } from "@/config/custom-order";
import { REQUEST_SLUG } from "@/lib/custom-pieces";
import { cleanRequest, emptyRequest, loadRequest, missingLines, saveRequest, type CustomRequest } from "@/lib/custom-order/request";
import { cn } from "@/components/ui/cn";
import heroPhoto from "@/public/images/custom-order-hero.jpg";
import CustomOrderButton from "./CustomOrderButton";

// Top of the homepage at every size (owner's design, 2026-12-26), and the whole
// /custom-order page, where it starts open. Phones: the tag hangs in the
// middle. Desktop (lg): larger, over the wall on the right, so the basket stays
// in view. A small "Have it made for you" tag hanging on a string over a photo
// of the Moses basket. "Make custom order" unfolds the tag into the form;
// the X folds it back. The customer TYPES what they want, line by line, so
// nothing suggests a fixed product:
//
//   "I'd like a [chunky throw] in [wine red and ivory], sized [...], needed by [...]"
//   Is it a gift?  [Yes] [No]
//
// "Ask for this piece" keeps the request (lib/custom-order/request.ts) and
// opens /custom-order/request. Words, examples and limits: config/custom-order.ts.
//
// Open and closed: this file only sets data-open; the movement is all CSS
// (.cozi-tag in app/globals.css). On the homepage the server sends it closed. If a
// saved request is found in the browser (they came back to edit it), the tag
// is shown open at once, without the movement. Folding it only hides the form,
// so nothing typed is lost. The hidden half is inert + visibility: hidden, out
// of reach of keyboards and screen readers.

const subscribeNoop = () => () => {};

const ERROR_TEXT: Record<CustomRequestField, string> = {
  piece: "Tell us what you'd like us to make.",
  colours: "Tell us your colours.",
  size: "",
  when: "",
};

/** Where a form line comes in the drop-in order (0 = first). */
const lineOrder = (i: number) => ({ "--line": i }) as CSSProperties;

export default function CustomOrderTag({ startOpen = false, startPiece = "" }: {
  /** /custom-order: the form is already open, in the server's HTML too. */
  startOpen?: boolean;
  /** Filled in as the piece, unless they already typed a request. */
  startPiece?: string;
}) {
  const id = useId();
  // Coming back from the request page keeps what they typed. sessionStorage
  // only exists in the browser, so it's read after hydration.
  const isClient = useSyncExternalStore(subscribeNoop, () => true, () => false);
  const [edited, setEdited] = useState<CustomRequest | null>(null);
  const saved = isClient ? loadRequest() : null;
  const request = edited ?? saved ?? { ...emptyRequest(), piece: startPiece };
  // null until they tap: open on /custom-order, or if a saved request came back
  // with them.
  const [toggled, setToggled] = useState<boolean | null>(null);
  const open = toggled ?? (startOpen || saved !== null);
  const formRef = useRef<HTMLDivElement>(null);
  const openButtonRef = useRef<HTMLButtonElement>(null);
  const [errors, setErrors] = useState<Partial<Record<CustomRequestField, boolean>>>({});
  const inputs = useRef<Partial<Record<CustomRequestField, HTMLInputElement | null>>>({});

  // After a tap, focus follows: to the form area (not a text box, which would
  // bring up the phone keyboard), or back to "Make custom order".
  useEffect(() => {
    if (toggled === null) return;
    (toggled ? formRef.current : openButtonRef.current)?.focus({ preventScroll: true });
  }, [toggled]);

  const edit = (key: CustomRequestField, value: string) => {
    setEdited({ ...request, [key]: value });
    if (errors[key] && value.trim()) setErrors((e) => ({ ...e, [key]: false }));
  };

  const ask = (e: MouseEvent<HTMLAnchorElement>) => {
    const missing = missingLines(request);
    if (missing.length > 0) {
      e.preventDefault();
      setErrors(Object.fromEntries(missing.map((k) => [k, true])));
      inputs.current[missing[0]]?.focus();
      return;
    }
    saveRequest(cleanRequest(request));
  };

  return (
    <section
      aria-labelledby="custom-tag-heading"
      data-open={open}
      data-untouched={toggled === null || undefined}
      className="cozi-tag relative isolate min-h-[480px] overflow-clip bg-line md:min-h-[640px] lg:min-h-[clamp(700px,48vw,760px)]"
    >
      {/* Phones: wider than the screen when open (the photo covers the taller
          section), hence 125vw. The page stops growing at 3xl and 4xl. */}
      <Image
        src={heroPhoto}
        alt=""
        fill
        loading="eager"
        fetchPriority="high"
        sizes="(min-width: 2240px) 1888px, (min-width: 1632px) 1536px, (min-width: 768px) 100vw, 125vw"
        className="-z-10 object-cover object-[25%_0] lg:object-[0_38%]"
      />

      <div className="cozi-tag__hang relative pb-[86px] pt-[34px] lg:pb-12 lg:pt-[72px]">
        <div className="cozi-tag__card relative mx-auto">
          <div aria-hidden="true" className="absolute inset-0 drop-shadow-[0_8px_20px_rgba(77,24,8,0.14)]">
            <div className="cozi-tag__paper h-full bg-white" />
          </div>
          {/* The string, from the top edge of the photo to the ring. */}
          <div aria-hidden="true" className="absolute -top-[34px] left-1/2 z-10 h-14 w-0.5 -translate-x-1/2 bg-brown lg:-top-[72px] lg:h-[94px]" />

          <div className="relative pt-3.5">
            {/* The tag's ring hole. */}
            <div aria-hidden="true" className="mx-auto mb-2 h-4 w-4 rounded-full border-4 border-[#C98A4B] bg-brown" />
            <h1 id="custom-tag-heading" className="whitespace-nowrap text-center font-heading text-[20px] font-semibold leading-7 text-brown lg:text-[28px] lg:leading-9">
              Have it made for you
            </h1>

            <button
              type="button"
              aria-label="Close the custom order form"
              inert={!open}
              onClick={() => setToggled(false)}
              className="cozi-tag__close focus-ring absolute right-1 top-1.5 grid h-11 w-11 place-items-center rounded-full text-brown focus-visible:-outline-offset-4"
            >
              <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>

            {/* Folded: the intro line and the button. */}
            <div className="cozi-tag__fold cozi-tag__fold--intro" inert={open}>
              <div>
                <div className="mx-auto w-[222px] pb-[18px] pt-[3px] lg:w-[300px] lg:pb-7 lg:pt-2">
                  <p className="text-center font-body text-[13px] leading-[19px] text-stone lg:text-base lg:leading-6">
                    Describe it your way.
                    <br /> We make it by hand.
                  </p>
                  <button
                    ref={openButtonRef}
                    type="button"
                    aria-expanded={open}
                    aria-controls={`${id}-form`}
                    onClick={() => setToggled(true)}
                    className="focus-ring mt-3 flex h-12 w-full items-center justify-center gap-3 whitespace-nowrap rounded-[4px] bg-burgundy font-body text-[13px] font-semibold uppercase tracking-[0.1em] text-milk transition-colors duration-150 hover:bg-burgundy-dark lg:mt-5 lg:h-14"
                  >
                    Make custom order
                    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                      <path d="M12 4v16M6 14l6 6 6-6" />
                    </svg>
                  </button>
                </div>
              </div>
            </div>

            {/* Unfolded: the form. */}
            <div className="cozi-tag__fold cozi-tag__fold--form" inert={!open}>
              <div
                ref={formRef}
                id={`${id}-form`}
                role="group"
                aria-labelledby="custom-tag-heading"
                tabIndex={-1}
                className="outline-none"
              >
                <div className="cozi-tag__form px-5 pb-6 lg:px-8 lg:pb-7">
                  <div className="mt-4 flex flex-col gap-2.5">
                    {CUSTOM_REQUEST_LINES.map((line, i) => {
                      const inputId = `${id}-${line.key}`;
                      const errorId = `${inputId}-error`;
                      return (
                        <div key={line.key} className="cozi-tag__line" style={lineOrder(i)}>
                          <div className="flex items-center gap-2.5">
                            <label htmlFor={inputId} className="shrink-0 font-body text-base font-medium text-brown">
                              {line.label}
                              <span className="sr-only">{` (${line.receiptLabel}${line.required ? "" : ", optional"})`}</span>
                            </label>
                            <input
                              ref={(el) => {
                                inputs.current[line.key] = el;
                              }}
                              id={inputId}
                              type="text"
                              value={request[line.key]}
                              maxLength={line.max}
                              placeholder={line.placeholder}
                              required={line.required}
                              aria-invalid={errors[line.key] || undefined}
                              aria-describedby={errors[line.key] ? errorId : undefined}
                              onChange={(e) => edit(line.key, e.target.value)}
                              className={cn(
                                "h-12 min-w-0 flex-1 rounded-[4px] bg-cream px-3.5 font-body text-base text-brown placeholder:text-stone focus:outline-none",
                                errors[line.key]
                                  ? "border-2 border-error px-[13px]"
                                  : "border border-[#C98A6B] focus:border-2 focus:border-brown focus:px-[13px]",
                              )}
                            />
                          </div>
                          {errors[line.key] && (
                            <p id={errorId} className="mt-1 text-right font-body text-[13px] font-medium text-error">
                              {ERROR_TEXT[line.key]}
                            </p>
                          )}
                        </div>
                      );
                    })}

                    <div role="group" aria-labelledby={`${id}-gift`} className="cozi-tag__line mt-1 flex items-center gap-2.5" style={lineOrder(4)}>
                      <span id={`${id}-gift`} className="flex-1 font-body text-base font-medium text-brown">
                        Is it a gift?
                      </span>
                      {[true, false].map((yes) => (
                        <button
                          key={String(yes)}
                          type="button"
                          aria-pressed={request.gift === yes}
                          onClick={() => setEdited({ ...request, gift: yes })}
                          className={cn(
                            "focus-ring h-11 min-w-[72px] rounded-[4px] border px-4 font-body text-sm font-semibold uppercase tracking-[0.08em]",
                            request.gift === yes ? "border-brown bg-brown text-milk" : "border-[#C98A6B] bg-cream text-brown",
                          )}
                        >
                          {yes ? "Yes" : "No"}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="cozi-tag__line" style={lineOrder(5)}>
                    <CustomOrderButton
                      tone="white"
                      label="Ask for this piece"
                      href={`/custom-order/${REQUEST_SLUG}`}
                      onClick={ask}
                      className="mt-7 w-[calc(100%-14px)]"
                    />
                  </div>
                  <p className="cozi-tag__line mt-3 text-balance text-center font-body text-[13px] leading-5 text-stone" style={lineOrder(6)}>
                    Nothing to pay now. We agree the details and price with you on WhatsApp.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
