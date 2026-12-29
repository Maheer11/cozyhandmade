"use client";

// The Stripe card form, shared by the checkout (app/checkout/page.tsx) and the
// custom order payment page (app/pay/[token]). Moved here from the checkout
// page, which behaves as before.

import { useEffect, useRef, useState, type ReactNode } from "react";
import { PaymentElement, useElements, useStripe } from "@stripe/react-stripe-js";
import type { CurrencyCode } from "@/lib/currency/types";

const ACCENT = "#8B2035";

// DB-verified order summary — returned by /api/payments/stripe/status once
// the webhook has actually created the order. The confirmation screen reads
// ONLY from this, never from a client-side recomputed value — see the
// "Total Paid" bug this replaces.
export interface OrderConfirmationSummary {
  totalAmountEUR: number | null;
  chargedAmount: number;
  currency: CurrencyCode;
  paymentChannel: string;
}

export function IcoShield() {
  return (
    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
    </svg>
  );
}

export function IcoArrow() {
  return (
    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
    </svg>
  );
}

/* ─────────────────────────────────────────────────────────
   STRIPE ELEMENTS APPEARANCE

   Without this, <Elements> renders PaymentElement in Stripe's stock theme —
   a different font, different input height and different spacing from every
   other field on this page. On a narrow screen that mismatch is what reads
   as a "misaligned" payment box, because the card input genuinely doesn't
   line up with the address inputs above it.

   fontSizeBase is deliberately 16px and must NOT be reduced. iOS Safari
   auto-zooms the viewport whenever a focused input renders below 16px, and
   that zoom is what makes a mobile checkout feel broken — the page jumps,
   the layout shifts sideways, and pinch-to-zoom is left in a strange state.
   Shrink the surrounding copy instead; this one value has to stay.
───────────────────────────────────────────────────────── */
export const STRIPE_APPEARANCE = {
  theme: "stripe" as const,
  variables: {
    // Poppins, with fallbacks. Stripe renders the card field inside its own
    // iframe, which cannot see the page's next/font, so it uses Poppins only
    // where the visitor's device already has it and falls back otherwise.
    fontFamily: 'Poppins, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
    fontSizeBase: "16px",
    colorPrimary: ACCENT,
    colorText: "#4D1808",
    colorBackground: "#FFFFFF",
    colorTextSecondary: "#7A6A62",
    colorDanger: "#B3261E",
    borderRadius: "16px",
    spacingUnit: "4px",
  },
  rules: {
    ".Input": {
      // Height and padding chosen to match the site's own inputs, so the
      // card field sits flush with the address fields rather than a few
      // pixels taller or shorter.
      padding: "12px 14px",
      border: "1px solid #7A6A62",
      boxShadow: "none",
    },
    ".Input:focus": {
      border: "2px solid #4D1808",
      boxShadow: "none",
      outline: "none",
    },
    ".Label": {
      fontSize: "14px",
      fontWeight: "600",
      color: "#4D1808",
      marginBottom: "8px",
    },
    ".Tab, .Block": {
      border: "1px solid #E2DCD3",
      boxShadow: "none",
    },
    ".Tab--selected": {
      border: `1px solid ${ACCENT}`,
      color: ACCENT,
    },
  },
};

/* ═════════════════════════════════════════════════════════
   STRIPE CARD FORM — mounted inside <Elements>, owns the Pay sequence +
   the post-payment "wait for webhook to actually create the order" poll.

   Deferred intent flow: no PaymentIntent exists while the customer fills
   in the form. Pressing Pay runs, in order:
     1. elements.submit()  — validates the card fields
     2. requestIntent()    — the server prices the order and returns the
                             client secret of this attempt's ONE intent
     3. stripe.confirmPayment({ elements, clientSecret })
   so the amount charged is always the server's figure at the moment of
   paying. The webhook is the only thing that ever creates an order — this
   only calls onSuccess once /api/payments/stripe/status confirms it happened.
═════════════════════════════════════════════════════════ */
export type IntentResult =
  | { ok: true; clientSecret: string }
  | { ok: false; error: string; code?: string; paymentIntentId?: string };

export default function StripeCardForm({
  amountCents, formattedTotal, orderRef, requestIntent, terms, canPay, beforePay, returnPath, buttonColour = "#635BFF", onSuccess, onRefunded,
}: {
  amountCents: number;
  formattedTotal: string;
  orderRef: string;
  requestIntent: () => Promise<IntentResult>;
  /** The "I agree" line, shown between the card fields and the button. */
  terms: ReactNode;
  /** false keeps the button disabled. */
  canPay: boolean;
  /** Checks the rest of the page when Pay is pressed; false stops there. */
  beforePay?: () => boolean;
  /** Where a bank's own page returns to, if it ever leaves the site. */
  returnPath: string;
  buttonColour?: string;
  onSuccess: (orderId: string, summary: OrderConfirmationSummary) => void;
  onRefunded: (info: { reason: string; productName: string | null }) => void;
}) {
  const stripe = useStripe();
  const elements = useElements();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [waitingForOrder, setWaitingForOrder] = useState(false);
  // Synchronous double-tap guard. `submitting` is React state, so a second
  // tap in the same frame still sees false; a ref is set immediately.
  const inFlight = useRef(false);

  // Display only — keeps the Payment Element's own amount in step with the
  // page total (wallets and some card flows show it). The charged amount is
  // decided by the server when Pay is pressed, not by this.
  useEffect(() => {
    elements?.update({ amount: amountCents });
  }, [elements, amountCents]);

  async function pollForOrder(paymentIntentId: string) {
    setWaitingForOrder(true);
    for (let attempt = 0; attempt < 20; attempt++) {
      await new Promise((r) => setTimeout(r, 1500));
      try {
        const res = await fetch(`/api/payments/stripe/status?payment_intent_id=${encodeURIComponent(paymentIntentId)}`);
        const data = await res.json();
        if (data.status === "completed" && data.order_id) {
          onSuccess(data.order_id, {
            totalAmountEUR: data.total_amount_eur,
            chargedAmount: data.charged_amount,
            currency: data.currency,
            paymentChannel: data.payment_channel,
          });
          return;
        }
        if (data.status === "refunded") {
          // The item sold out before checkout_verified_order could reserve
          // it — the webhook already refunded automatically. No order will
          // ever exist for this payment_intent_id by design, so there is
          // nothing to keep polling for; stop immediately rather than
          // waiting out the rest of the loop.
          onRefunded({ reason: data.reason, productName: data.product_name });
          return;
        }
      } catch {
        // transient — keep polling
      }
    }
    setWaitingForOrder(false);
    setError(`Your payment succeeded and we're finishing your order. This is taking a little longer than usual. Contact us with order reference ${orderRef} if you don't hear from us soon.`);
  }

  async function handleSubmit() {
    if (!stripe || !elements || inFlight.current) return;
    if (beforePay && !beforePay()) return;
    inFlight.current = true;
    setError("");
    setSubmitting(true);
    try {
      const { error: submitError } = await elements.submit();
      if (submitError) {
        setError(submitError.message ?? "Please check your card details and try again.");
        return;
      }

      const intent = await requestIntent();
      if (!intent.ok) {
        // Paid already (e.g. the first of two taps went through) — don't
        // charge again, just wait for that payment's order.
        if (intent.code === "already_paid" && intent.paymentIntentId) {
          await pollForOrder(intent.paymentIntentId);
          return;
        }
        setError(intent.error);
        return;
      }

      const { error: confirmError, paymentIntent } = await stripe.confirmPayment({
        elements,
        clientSecret: intent.clientSecret,
        confirmParams: { return_url: `${window.location.origin}${returnPath}` },
        redirect: "if_required",
      });

      if (confirmError) {
        setError(confirmError.message ?? "Payment failed. Please check your card details and try again.");
        return;
      }
      if (paymentIntent?.status !== "succeeded") {
        setError(`Payment status: ${paymentIntent?.status ?? "unknown"}. Please try again.`);
        return;
      }

      await pollForOrder(paymentIntent.id);
    } catch {
      setError("Network error. Please check your connection and try again.");
    } finally {
      inFlight.current = false;
      setSubmitting(false);
    }
  }

  const busy = submitting || waitingForOrder;

  return (
    <div>
      {/* Accordion with the card form already open: on a narrow screen the
          default tab layout puts payment-method tabs across the top, which
          wrap awkwardly and push the card fields below the fold. */}
      <PaymentElement options={{ layout: { type: "accordion", defaultCollapsed: false }, paymentMethodOrder: ["apple_pay", "card"] }} />

      <div className="mt-4">
        {terms}
      </div>

      {error && (
        <p role="alert" className="mt-3 text-xs text-error bg-error/10 border border-error/20 rounded-tile px-4 py-2.5">
          {error}
        </p>
      )}

      <button type="button" onClick={handleSubmit} disabled={!canPay || !stripe || busy}
        className="mt-5 w-full lg:w-auto inline-flex items-center justify-center gap-2 px-10 py-4 lg:py-3
                   rounded-button text-white font-semibold text-sm tracking-wide transition-all duration-200 shadow-sm
                   disabled:opacity-40 disabled:cursor-not-allowed disabled:translate-y-0
                   enabled:hover:-translate-y-px"
        style={{ backgroundColor: buttonColour }}>
        {waitingForOrder ? "Confirming your order…" : submitting ? "Processing payment…" : <>Pay <span className="tabular-nums">{formattedTotal}</span> with Stripe <IcoArrow /></>}
      </button>
      <div className="mt-2 flex items-center gap-1.5 text-xs text-success">
        <div className="text-success"><IcoShield /></div>
        PCI-DSS Level 1 compliant · Stripe certified
      </div>
    </div>
  );
}
