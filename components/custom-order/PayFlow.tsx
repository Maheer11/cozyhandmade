"use client";

// /pay/<link>, while it can be paid: what was agreed, the customer's details,
// and the card form. The amount charged is always read from the database when
// Pay is pressed; this page only sends back the total it showed.

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Elements } from "@stripe/react-stripe-js";
import type { StripeElementsOptionsMode } from "@stripe/stripe-js";
import { Field } from "@/components/checkout/fields";
import StripeCardForm, { STRIPE_APPEARANCE, type IntentResult } from "@/components/checkout/StripeCardForm";
import { validateShip, type ShipInfo } from "@/lib/checkout/address";
import { STRIPE_CHARGE_CURRENCY } from "@/lib/checkout/amounts";
import { EMPTY_SHIP } from "@/lib/custom-order/draft";
import { eur } from "@/lib/custom-order/messages";
import { whatsappLink } from "@/lib/social-links";
import { getStripePromise } from "@/lib/stripe/client";
import PayMessage, { PayHeader } from "./PayMessage";
import TermsAgreement from "./TermsAgreement";

/** What was agreed. Never add contact details here: anyone with the link sees it. */
export interface PayView {
  token: string;
  reference: string;
  description: string;
  makingTime: string;
  pickup: boolean;
  country: string;
  countryName: string;
  itemEUR: number;
  deliveryEUR: number;
  totalEUR: number;
  /** What "pay in full" charges now: everything, or the rest after the first half. */
  dueEUR: number;
  dueCents: number;
  /** The first half, once paid. 0 before that. */
  paidEUR: number;
  /** Offered when the owner allows two payments and nothing is paid yet. */
  half: { nowEUR: number; nowCents: number; laterEUR: number } | null;
  priceVersion: number;
  payBy: string;
}

const FIELDS: { key: keyof ShipInfo; label: string; placeholder: string; autoComplete: string; type?: string; wide?: boolean; postOnly?: boolean }[] = [
  { key: "firstName", label: "First Name", placeholder: "e.g. Jane", autoComplete: "given-name" },
  { key: "lastName", label: "Last Name", placeholder: "e.g. Smith", autoComplete: "family-name" },
  { key: "email", label: "Email Address", placeholder: "e.g. jane@example.com", autoComplete: "email", type: "email", wide: true },
  { key: "phone", label: "Phone (for delivery updates)", placeholder: "e.g. +353 87 000 0000", autoComplete: "tel", type: "tel", wide: true },
  { key: "address", label: "Street Address", placeholder: "e.g. 12 Willow Lane", autoComplete: "address-line1", wide: true, postOnly: true },
  { key: "city", label: "City / Town", placeholder: "e.g. Dublin", autoComplete: "address-level2", postOnly: true },
  { key: "postcode", label: "Eircode or postcode", placeholder: "e.g. D02 AF30", autoComplete: "postal-code", postOnly: true },
];

const HEADING = "font-heading text-lg font-semibold text-brown";

export default function PayFlow({ view }: { view: PayView }) {
  const router = useRouter();
  const [ship, setShip] = useState<ShipInfo>({ ...EMPTY_SHIP, country: view.country });
  const [touched, setTouched] = useState<Partial<Record<keyof ShipInfo, boolean>>>({});
  const [showAll, setShowAll] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [termsError, setTermsError] = useState("");
  const [paid, setPaid] = useState<{ amount: number; email: string } | null>(null);
  const [wantsHalf, setWantsHalf] = useState(false);
  const isRest = view.paidEUR > 0;
  // The owner may switch "two parts" off while this page is open.
  const half = wantsHalf ? view.half : null;
  const nowEUR = half ? half.nowEUR : view.dueEUR;
  const nowCents = half ? half.nowCents : view.dueCents;
  // Changing between full and half gives the order a new version on the server;
  // it is only good for the page version it came from.
  const version = useRef({ page: view.priceVersion, now: view.priceVersion });
  const [elementsOptions] = useState<StripeElementsOptionsMode>(() => ({
    mode: "payment",
    amount: view.dueCents,
    currency: STRIPE_CHARGE_CURRENCY,
    paymentMethodTypes: ["card"],
    appearance: STRIPE_APPEARANCE,
  }));

  if (paid && isRest) {
    return (
      <PayMessage
        title="Thank you, you're all paid!"
        body={`We've received ${eur(paid.amount)}. ${view.pickup ? "We'll be in touch to arrange pickup in Dublin." : "We'll send your piece and email you when it's on its way."}`}
        reference={view.reference}
      />
    );
  }
  if (paid) {
    // From what was charged, not from what was ticked.
    const left = Math.round((view.totalEUR - paid.amount) * 100) / 100;
    return (
      <PayMessage
        title={`Thank you, ${ship.firstName.trim()}!`}
        body={`We've received ${eur(paid.amount)} and your piece is in our hands. We'll email your confirmation to ${paid.email}.`}
        reference={view.reference}
      >
        {left > 0 && <p className="mt-4 font-body text-sm font-semibold text-brown">{eur(left)} left to pay when it&apos;s ready. We&apos;ll send you the link.</p>}
        <p className="mt-4 font-body text-sm text-brown">Making time: {view.makingTime}</p>
      </PayMessage>
    );
  }

  // The rest is sent to the address given with the first half.
  const fields = isRest ? [] : FIELDS.filter((f) => !(view.pickup && f.postOnly));
  const errors = validateShip({ ...ship, country: view.country });
  const errorFor = (key: keyof ShipInfo) => (showAll || touched[key] ? errors[key] : undefined);

  const beforePay = () => {
    setShowAll(true);
    const first = fields.find((f) => errors[f.key]);
    if (!agreed) setTermsError("Please agree to the terms before you pay.");
    if (first) document.getElementById(`pay-${first.key}`)?.focus();
    else if (!agreed) document.getElementById("pay-terms")?.focus();
    return !first && agreed;
  };

  const requestIntent = async (): Promise<IntentResult> => {
    if (version.current.page !== view.priceVersion) version.current = { page: view.priceVersion, now: view.priceVersion };
    const res = await fetch(`/api/pay/${view.token}/intent`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ship, expected_total_cents: nowCents, price_version: version.current.now, pay_half: !!half }),
    });
    const data = (await res.json().catch(() => null)) as
      | { client_secret?: string; payment_intent_id?: string; price_version?: number; error?: string; code?: string }
      | null;
    if (res.ok && data?.client_secret) {
      if (data.price_version) version.current.now = data.price_version;
      return { ok: true, clientSecret: data.client_secret };
    }
    // The order moved on (new price, paid, cancelled, expired): show it as it is now.
    if (data?.code && ["price_changed", "paid", "half_paid", "cancelled", "expired", "not_found"].includes(data.code)) router.refresh();
    return { ok: false, error: data?.error ?? "Could not start payment. Please try again.", code: data?.code, paymentIntentId: data?.payment_intent_id };
  };

  return (
    <div className="bg-cream">
      <PayHeader />
      <div className="page-container max-w-xl pb-16 pt-6 lg:grid lg:max-w-5xl lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start lg:gap-12">
        <section aria-labelledby="pay-summary" className="rounded-2xl bg-white p-5 font-body text-brown lg:sticky lg:top-24 lg:order-2">
          <p className="text-xs text-stone">Custom order {view.reference}</p>
          <h1 id="pay-summary" className="mt-1 break-words font-heading text-xl font-semibold">{view.description}</h1>
          <dl className="mt-4 flex flex-col gap-2 text-sm">
            <Row label="Making time" value={view.makingTime} />
            <Row label="Piece" value={eur(view.itemEUR)} />
            <Row
              label={view.pickup ? "Pickup in Dublin" : `Delivery to ${view.countryName}`}
              value={view.deliveryEUR === 0 ? "Free" : eur(view.deliveryEUR)}
            />
            <div className="flex justify-between gap-3 border-t border-line pt-3 text-base font-semibold">
              <dt>Total</dt>
              <dd data-testid="pay-total" className="tabular-nums">{eur(view.totalEUR)}</dd>
            </div>
            {isRest && (
              <>
                <Row label="Already paid" value={`−${eur(view.paidEUR)}`} />
                <div className="flex justify-between gap-3 text-base font-semibold">
                  <dt>Left to pay</dt>
                  <dd data-testid="pay-left" className="tabular-nums">{eur(view.dueEUR)}</dd>
                </div>
              </>
            )}
          </dl>
          <p className="mt-3 text-xs leading-[18px] text-stone">
            Pay by {view.payBy}. Something not right?{" "}
            <a href={whatsappLink(`Hi Cozi! Could we change something on my custom order ${view.reference}?`)} target="_blank" rel="noopener noreferrer" className="font-semibold text-burgundy underline underline-offset-2">
              Message us before you pay
            </a>
          </p>
        </section>

        <div className="mt-8 lg:mt-0">
          {view.half && (
            <fieldset className="mb-8">
              <legend className={HEADING}>How would you like to pay?</legend>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <PayChoice
                  checked={!half}
                  onChoose={() => setWantsHalf(false)}
                  title="Pay in full"
                  amount={eur(view.totalEUR)}
                  note="Nothing more to pay later."
                />
                <PayChoice
                  checked={!!half}
                  onChoose={() => setWantsHalf(true)}
                  title="Pay half now"
                  amount={eur(view.half.nowEUR)}
                  note={`Then ${eur(view.half.laterEUR)} when it's ready${view.deliveryEUR > 0 ? ", with delivery" : ""}.`}
                />
              </div>
            </fieldset>
          )}

          {!isRest && <h2 className={HEADING}>Your details</h2>}
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            {fields.map((f) => (
              <Field
                key={f.key}
                id={`pay-${f.key}`}
                label={f.label}
                type={f.type}
                inputMode={f.type === "email" ? "email" : f.type === "tel" ? "tel" : undefined}
                autoComplete={f.autoComplete}
                placeholder={f.placeholder}
                value={ship[f.key]}
                onChange={(v) => setShip((s) => ({ ...s, [f.key]: v }))}
                onBlur={() => setTouched((t) => ({ ...t, [f.key]: true }))}
                error={errorFor(f.key)}
                span2={f.wide}
              />
            ))}
          </div>
          <p className="mt-4 rounded-xl bg-peach px-4 py-3 font-body text-[13px] leading-[19px] text-brown">
            {view.pickup ? (
              isRest ? "Your piece is ready. We'll arrange pickup in Dublin once this is paid." : "You'll pick this up in Dublin. We'll message you when it's ready."
            ) : isRest ? (
              <>
                Your piece is ready. We&apos;ll send it to the address you gave with your first payment.{" "}
                <a href={whatsappLink(`Hi Cozi! Could you change the delivery address on my custom order ${view.reference}?`)} target="_blank" rel="noopener noreferrer" className="font-semibold text-burgundy underline underline-offset-2">
                  Ask us to change it
                </a>
              </>
            ) : (
              <>
                Delivery country: <strong>{view.countryName}</strong>. The price is for this country.{" "}
                <a href={whatsappLink(`Hi Cozi! Could you change the delivery country on my custom order ${view.reference}?`)} target="_blank" rel="noopener noreferrer" className="font-semibold text-burgundy underline underline-offset-2">
                  Ask us to change it
                </a>
              </>
            )}
          </p>

          <h2 className={`${HEADING} mb-4 mt-8`}>Payment</h2>
          <Elements stripe={getStripePromise()} options={elementsOptions}>
            <StripeCardForm
              amountCents={nowCents}
              formattedTotal={eur(nowEUR)}
              orderRef={view.reference}
              requestIntent={requestIntent}
              beforePay={beforePay}
              canPay
              returnPath={`/pay/${view.token}`}
              buttonColour="#8B2035"
              terms={
                <TermsAgreement
                  id="pay-terms"
                  checked={agreed}
                  error={termsError}
                  onChange={(on) => {
                    setAgreed(on);
                    setTermsError("");
                  }}
                />
              }
              onSuccess={(_orderId, summary) => {
                setPaid({ amount: summary.chargedAmount, email: ship.email.trim() });
                window.scrollTo({ top: 0 });
              }}
              onRefunded={() => router.refresh()}
            />
          </Elements>
        </div>
      </div>
    </div>
  );
}

function PayChoice({ checked, onChoose, title, amount, note }: {
  checked: boolean;
  onChoose: () => void;
  title: string;
  amount: string;
  note: string;
}) {
  return (
    <label
      className={`flex cursor-pointer items-start gap-3 rounded-tile bg-white p-4 font-body text-brown has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brown ${
        checked ? "ring-2 ring-brown" : "ring-1 ring-stone"
      }`}
    >
      <input type="radio" name="pay-part" checked={checked} onChange={onChoose} className="mt-0.5 h-5 w-5 shrink-0 accent-burgundy" />
      <span className="min-w-0">
        <span className="block text-sm font-medium">{title}</span>
        <span className="mt-1 block text-lg font-semibold tabular-nums">{amount}</span>
        <span className="mt-1 block text-[13px] leading-[19px] text-stone">{note}</span>
      </span>
    </label>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3">
      <dt>{label}</dt>
      <dd className="text-right tabular-nums">{value}</dd>
    </div>
  );
}
