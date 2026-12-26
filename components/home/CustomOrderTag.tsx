"use client";

import Image from "next/image";
import { useId, useRef, useState, useSyncExternalStore, type MouseEvent } from "react";
import { CUSTOM_REQUEST_LINES, type CustomRequestField } from "@/config/custom-order";
import { REQUEST_SLUG } from "@/lib/custom-pieces";
import { cleanRequest, emptyRequest, loadRequest, missingLines, saveRequest, type CustomRequest } from "@/lib/custom-order/request";
import { cn } from "@/components/ui/cn";
import customOrderArt from "@/public/images/custom-order-bg.png";
import CustomOrderButton from "./CustomOrderButton";

// Top of the homepage on phones and tablets (below lg; owner's decisions,
// 2026-12-26): the "Have it made for you" tag. The customer TYPES what they
// want, line by line, so nothing suggests a fixed product:
//
//   "I'd like a [chunky throw] in [wine red and ivory], sized [...], needed by [...]"
//   Is it a gift?  [Yes] [No]
//
// "Ask for this piece" keeps the request (lib/custom-order/request.ts) and
// opens /custom-order/request: a Cozi receipt of it, then where to reply and
// "Send on WhatsApp". Words, examples and limits: config/custom-order.ts.
//
// Above the tag, the Cozi artwork sits small and still on a short peach band.

const subscribeNoop = () => () => {};

const ERROR_TEXT: Record<CustomRequestField, string> = {
  piece: "Tell us what you'd like us to make.",
  colours: "Tell us your colours.",
  size: "",
  when: "",
};

export default function CustomOrderTag() {
  const id = useId();
  // Coming back from the request page keeps what they typed. sessionStorage
  // only exists in the browser, so it's read after hydration.
  const isClient = useSyncExternalStore(subscribeNoop, () => true, () => false);
  const [edited, setEdited] = useState<CustomRequest | null>(null);
  const request = edited ?? (isClient ? loadRequest() : null) ?? emptyRequest();
  const [errors, setErrors] = useState<Partial<Record<CustomRequestField, boolean>>>({});
  const inputs = useRef<Partial<Record<CustomRequestField, HTMLInputElement | null>>>({});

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
    <section aria-labelledby="custom-tag-heading" className="lg:hidden">
      {/* Short, still band: the whole artwork, small. The bottom of the band
          is where the tag's top overlaps. */}
      <div className="bg-peach pb-[76px] pt-4">
        <Image src={customOrderArt} alt="" preload sizes="196px" className="mx-auto block h-28 w-auto" />
      </div>

      <div className="relative -mt-[60px] px-4">
        <div className="relative mx-auto max-w-120">
          <div aria-hidden="true" className="absolute inset-0 drop-shadow-[0_8px_20px_rgba(77,24,8,0.14)]">
            <div className="h-full bg-white [clip-path:polygon(36px_0,calc(100%-36px)_0,100%_36px,100%_100%,0_100%,0_36px)]" />
          </div>

          <div className="relative px-5 pb-6 pt-5">
            {/* The tag's ring hole. */}
            <div aria-hidden="true" className="mx-auto mb-2.5 h-4 w-4 rounded-full border-4 border-[#C98A4B] bg-brown" />
            <h1 id="custom-tag-heading" className="text-center font-heading text-[22px] font-semibold leading-7 text-brown">
              Have it made for you
            </h1>
            <p className="mt-1 text-center font-body text-[13px] leading-5 text-stone">
              Describe it your way. We make it by hand.
            </p>

            <div className="mt-4 flex flex-col gap-2.5">
              {CUSTOM_REQUEST_LINES.map((line) => {
                const inputId = `${id}-${line.key}`;
                const errorId = `${inputId}-error`;
                return (
                  <div key={line.key}>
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

              <div role="group" aria-labelledby={`${id}-gift`} className="mt-1 flex items-center gap-2.5">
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

            <CustomOrderButton
              tone="white"
              label="Ask for this piece"
              href={`/custom-order/${REQUEST_SLUG}`}
              onClick={ask}
              className="mt-7 w-[calc(100%-14px)]"
            />
            <p className="mt-3 text-balance text-center font-body text-[13px] leading-5 text-stone">
              Nothing to pay now. We agree the details and price with you on WhatsApp.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
