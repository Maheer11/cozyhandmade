"use client";

// Shown once a custom order request is saved: the short reference, and
// "Chat on WhatsApp" with the request already written in the message.

import { useEffect, useRef } from "react";
import Button from "@/components/ui/Button";
import type { CustomRequestPayload } from "@/lib/custom-order/contact";
import { requestWhatsAppMessage } from "@/lib/custom-order/messages";
import { whatsappLink } from "@/lib/social-links";

export default function RequestSent({ payload, reference }: { payload: CustomRequestPayload; reference: string }) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    window.scrollTo({ top: 0 });
    headingRef.current?.focus();
  }, []);

  return (
    <div className="page-container max-w-xl py-12 text-center lg:py-20">
      <h1 ref={headingRef} tabIndex={-1} className="break-words font-heading text-2xl font-semibold text-brown focus:outline-none lg:text-[32px] lg:leading-[38px]">
        Thank you, {payload.name}.
      </h1>
      <p className="mt-3 font-body text-base text-brown">
        We have your request. We&apos;ll send your price to <strong className="[overflow-wrap:anywhere]">{payload.email}</strong>.
      </p>
      <p className="mt-6 font-body text-[13px] text-stone">Your reference</p>
      <p className="font-body text-xl font-semibold tracking-[0.1em] text-brown">{reference}</p>
      <div className="mt-8 flex flex-col items-center gap-3">
        <a
          href={whatsappLink(requestWhatsAppMessage(payload, reference))}
          target="_blank"
          rel="noopener noreferrer"
          className="focus-ring inline-flex min-h-12 w-full max-w-xs items-center justify-center rounded-full bg-burgundy px-8 font-body text-base font-semibold text-milk hover:bg-burgundy-dark"
        >
          Chat on WhatsApp
        </a>
        <Button href="/products" variant="secondary" className="w-full max-w-xs">Shop handmade</Button>
      </div>
    </div>
  );
}
