// The payment link's other screens: paid, cancelled, expired, not found. Each
// offers WhatsApp, with the order's reference already in the message.

import AnimatedCoziLogo from "@/components/brand/AnimatedCoziLogo";
import Link from "next/link";
import { whatsappLink } from "@/lib/social-links";

export function PayHeader() {
  return (
    <header className="sticky top-[env(safe-area-inset-top,0px)] z-30 border-b border-line bg-cream">
      <div className="mx-auto grid h-16 max-w-4xl grid-cols-[1fr_auto_1fr] items-center px-4 sm:px-6">
        <span />
        <Link href="/" aria-label="Cozi Handmade home" className="focus-ring rounded-small">
          <AnimatedCoziLogo variant="mark" surface="cream" className="h-12 w-auto" />
        </Link>
        <p className="inline-flex items-center gap-1.5 justify-self-end type-small font-semibold text-brown">
          <svg className="h-4 w-4 shrink-0 text-burgundy" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <rect x="3" y="11" width="18" height="11" rx="2" />
            <path d="M7 11V7a5 5 0 0110 0v4" />
          </svg>
          Secure
        </p>
      </div>
    </header>
  );
}

export default function PayMessage({ title, body, reference, children }: {
  title: string;
  body: string;
  reference?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="min-h-[80vh] bg-cream">
      <PayHeader />
      <div className="page-container max-w-xl py-12 text-center">
        <h1 className="font-heading text-2xl font-semibold text-brown">{title}</h1>
        <p className="mx-auto mt-3 max-w-sm font-body text-base text-brown">{body}</p>
        {reference && (
          <>
            <p className="mt-6 font-body text-[13px] text-stone">Your reference</p>
            <p className="font-body text-xl font-semibold tracking-[0.1em] text-brown">{reference}</p>
          </>
        )}
        {children}
        <a
          href={whatsappLink(reference ? `Hi Cozi! It's about my custom order ${reference}.` : "Hi Cozi! My payment link isn't opening.")}
          target="_blank"
          rel="noopener noreferrer"
          className="focus-ring mt-8 inline-flex min-h-12 w-full max-w-xs items-center justify-center rounded-button bg-burgundy px-8 font-body text-sm font-semibold text-milk hover:bg-burgundy-dark"
        >
          Chat on WhatsApp
        </a>
      </div>
    </div>
  );
}
