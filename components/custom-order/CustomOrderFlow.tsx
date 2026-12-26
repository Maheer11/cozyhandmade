"use client";

// The custom order steps (chosen design, 2026-12-24):
//
//   a piece          F2 details (size, colours, when) → F3 delivery → F4 payment
//   Something else   F2b your idea → F3b your details → request sent (no payment)
//
// The step is in the URL (?step=…) through history.pushState, so the
// browser's Back button steps back too. What the customer types is kept in
// sessionStorage (lib/custom-order/draft), so going back or reloading keeps it.
//
// F3 uses the checkout's own fields and rules (components/checkout/fields,
// lib/checkout/address) and its Dublin pickup rule (isDublinPickupEligible):
// pickup is only offered for a Dublin address, and the address stays.
//
// Payment (F4) needs the custom-piece backend (Phase 2). Until
// CUSTOM_ORDER_PAYMENTS_OPEN is true, F4 says card payment isn't open and the
// Pay button stays disabled. No price is ever shown as €0.00.

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import {
  CUSTOM_ORDER_PAYMENTS_OPEN,
  CUSTOM_ORDER_TERMS_HREF,
  WHEN_OPTIONS,
  lowestPriceEUR,
  sizePriceEUR,
  type CustomPiece,
} from "@/config/custom-pieces";
import { FOR_WHO_CHOICES } from "@/config/custom-order";
import { Field, SelectField } from "@/components/checkout/fields";
import { COUNTRY_OPTIONS, validateShip, type ShipErrors, type ShipInfo } from "@/lib/checkout/address";
import { calculateShipping, isDublinPickupEligible } from "@/lib/checkout/shipping";
import { clearDraft, loadDraft, saveDraft, type CustomOrderDraft } from "@/lib/custom-order/draft";
import { useCurrency } from "@/lib/currency/CurrencyContext";
import Button from "@/components/ui/Button";
import { cn } from "@/components/ui/cn";
import {
  ActionLabel,
  ChoiceGroup,
  FieldMessage,
  PieceImage,
  actionButtonClass,
  borderFor,
  choiceClass,
  fieldLabelClass,
  textInputClass,
  textareaClass,
} from "./ui";

const PIECE_STEPS = ["details", "delivery", "payment"] as const;
const OTHER_STEPS = ["details", "send"] as const;
type Step = (typeof PIECE_STEPS)[number] | (typeof OTHER_STEPS)[number] | "sent";

const COLOURS_MAX = 200;
const IDEA_MAX = 2000;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Photo for "Something else": yarn beside a chunky throw (site photo). */
const OTHER_IMAGE = "/images/our-story.jpg";
const OTHER_IMAGE_ALT = "A ball of wine red yarn beside a chunky knit throw";

/** "To be confirmed" stands in wherever a price isn't set: never €0.00. */
const TBC = "To be confirmed";

const subscribeNoop = () => () => {};

/** True after hydration. The draft lives in sessionStorage, which the server can't see. */
function useIsClient(): boolean {
  return useSyncExternalStore(subscribeNoop, () => true, () => false);
}

/**
 * piece: the piece being ordered, or null for "Something else".
 * sameTab: the pieces under the same tab, for the thumbnails on the first step.
 */
export default function CustomOrderFlow({ slug, piece, sameTab }: {
  slug: string;
  piece: CustomPiece | null;
  sameTab: CustomPiece[];
}) {
  const isClient = useIsClient();
  if (!isClient) return <FlowPlaceholder />;
  return <Flow slug={slug} piece={piece} sameTab={sameTab} />;
}

/** Same height as the first step's header and photo, so nothing jumps. */
export function FlowPlaceholder() {
  return (
    <div className="page-container max-w-xl pb-28 pt-2 lg:max-w-5xl" aria-hidden="true">
      <div className="h-16" />
      <div className="h-[262px] rounded-2xl bg-peach lg:h-[420px]" />
    </div>
  );
}

function Flow({ slug, piece, sameTab }: { slug: string; piece: CustomPiece | null; sameTab: CustomPiece[] }) {
  const steps: readonly Step[] = piece ? PIECE_STEPS : OTHER_STEPS;

  const router = useRouter();
  const searchParams = useSearchParams();
  const [draft, setDraft] = useState<CustomOrderDraft>(() => loadDraft(slug));
  const [sentTo, setSentTo] = useState<{ name: string; email: string } | null>(null);
  // How many steps this page pushed onto the history, so Back can pop them.
  const pushed = useRef(0);

  useEffect(() => {
    if (!sentTo) saveDraft(slug, draft);
  }, [slug, draft, sentTo]);

  const update = (patch: Partial<CustomOrderDraft>) => setDraft((d) => ({ ...d, ...patch }));

  // A later step needs the earlier ones done; otherwise show the first step
  // (e.g. someone opens ?step=payment directly, or storage was cleared).
  const detailsOk = piece ? !!draft.size && !!draft.colours.trim() : !!draft.note.trim();
  const deliveryOk = Object.keys(validateShip(draft.ship)).length === 0;
  const requested = searchParams.get("step") as Step | null;
  let step: Step = sentTo ? "sent" : "details";
  if (!sentTo && requested && (steps as readonly string[]).includes(requested)) {
    if (requested === "delivery" || requested === "send") step = detailsOk ? requested : "details";
    else if (requested === "payment") step = detailsOk && deliveryOk ? "payment" : detailsOk ? "delivery" : "details";
  }

  const goTo = (next: Step) => {
    pushed.current += 1;
    window.history.pushState(null, "", `?step=${next}`);
    window.scrollTo({ top: 0 });
  };

  const back = () => {
    const i = steps.indexOf(step);
    if (i <= 0) {
      // First step: leave the flow.
      if (window.history.length > 1) router.back();
      else router.push("/custom-order");
      return;
    }
    if (pushed.current > 0) {
      pushed.current -= 1;
      window.history.back();
    } else {
      const prev = steps[i - 1];
      window.history.replaceState(null, "", prev === "details" ? window.location.pathname : `?step=${prev}`);
    }
    window.scrollTo({ top: 0 });
  };

  const stepNumber = steps.indexOf(step) + 1;
  const stepLabel = step === "sent" ? "" : `${stepNumber} of ${steps.length}`;

  if (step === "sent" && sentTo) {
    return <Sent name={sentTo.name} email={sentTo.email} />;
  }

  const title = piece
    ? step === "details" ? piece.name : step === "delivery" ? "Delivery" : "Payment"
    : step === "details" ? "Something else" : "Your details";

  return (
    <div className="page-container max-w-xl pb-32 pt-2 lg:max-w-5xl lg:pb-16">
      <StepHeader title={title} stepLabel={stepLabel} onBack={back} />
      {piece ? (
        step === "details" ? (
          <PieceDetails piece={piece} sameTab={sameTab} draft={draft} update={update} onNext={() => goTo("delivery")} />
        ) : step === "delivery" ? (
          <PieceDelivery piece={piece} draft={draft} update={update} onNext={() => goTo("payment")} />
        ) : (
          <PiecePayment piece={piece} draft={draft} />
        )
      ) : step === "details" ? (
        <OtherIdea draft={draft} update={update} onNext={() => goTo("send")} />
      ) : (
        <OtherDetails
          draft={draft}
          update={update}
          onSent={(name, email) => {
            clearDraft(slug);
            setSentTo({ name, email });
            window.scrollTo({ top: 0 });
          }}
        />
      )}
    </div>
  );
}

/* ── Shared layout ───────────────────────────────────────────────────────── */

function StepHeader({ title, stepLabel, onBack }: { title: string; stepLabel: string; onBack: () => void }) {
  return (
    <div className="grid h-16 grid-cols-[44px_1fr_44px] items-center lg:mb-4">
      <button
        type="button"
        onClick={onBack}
        aria-label="Back"
        className="focus-ring grid h-11 w-11 place-items-center rounded-xl bg-white text-brown hover:bg-milk"
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
          <path d="M15 5l-7 7 7 7" />
        </svg>
      </button>
      <h1 className="truncate px-2 text-center font-heading text-[15px] font-medium leading-[21px] text-brown lg:text-xl">
        {title}
      </h1>
      <span className="whitespace-nowrap text-right font-body text-xs text-stone">{stepLabel}</span>
    </div>
  );
}

/** Two columns from lg: the photo left (sticky), the step right. */
function StepLayout({ media, children }: { media: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start lg:gap-12">
      <div className="lg:sticky lg:top-28">{media}</div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

/** The price + action bar: fixed to the bottom on phones and tablets,
 *  inline under the form from lg. */
function ActionBar({ label, value, children }: { label?: string; value: string; children: React.ReactNode }) {
  return (
    <div
      className="fixed inset-x-0 bottom-0 z-50 border-t border-line bg-white px-4 pt-4 lg:static lg:mt-8 lg:rounded-2xl lg:border lg:p-4"
      style={{ paddingBottom: "max(16px, env(safe-area-inset-bottom, 16px))" }}
    >
      <div className="mx-auto flex max-w-xl items-center justify-between gap-3 lg:max-w-none">
        <div className="min-w-0 font-body">
          {label && <span className="block text-xs leading-[17px] text-stone">{label}</span>}
          <span className="block text-sm font-medium leading-5 text-brown" aria-live="polite">{value}</span>
        </div>
        {children}
      </div>
    </div>
  );
}

function SummaryCard({ image, alt, eyebrow, name, lines }: {
  image: string | null;
  alt: string;
  eyebrow?: string;
  name: string;
  lines: string[];
}) {
  return (
    <div className="flex items-center gap-3.5 rounded-2xl bg-white p-2.5">
      <PieceImage image={image} alt={alt} sizes="92px" className="h-[76px] w-[76px] shrink-0 rounded-xl" />
      <div className="min-w-0 font-body text-xs leading-[18px] text-brown">
        {eyebrow && <p className="text-stone">{eyebrow}</p>}
        <p className="text-sm font-medium leading-5">{name}</p>
        {lines.map((l) => (
          <p key={l} className="truncate">{l}</p>
        ))}
      </div>
    </div>
  );
}

function colourLine(colours: string): string {
  return colours.trim() ? `Colours: ${colours.trim()}` : "We'll help you choose colours";
}

function whenLine(when: string): string {
  return when === "No rush" ? "No rush" : `Needed ${when.toLowerCase()}`;
}

/* ── F2: the piece ───────────────────────────────────────────────────────── */

function PieceDetails({ piece, sameTab, draft, update, onNext }: {
  piece: CustomPiece;
  sameTab: CustomPiece[];
  draft: CustomOrderDraft;
  update: (p: Partial<CustomOrderDraft>) => void;
  onNext: () => void;
}) {
  const { formatAmount } = useCurrency();
  const [errors, setErrors] = useState<{ size?: string; colours?: string }>({});
  const ids = useId();

  const price = draft.size ? sizePriceEUR(piece, draft.size) : lowestPriceEUR(piece);
  const priceLabel = draft.size || (price != null ? "From" : "Price");

  const next = () => {
    const e: typeof errors = {};
    if (!draft.size) e.size = "Choose a size.";
    if (!draft.colours.trim()) e.colours = "Tell us your colours.";
    setErrors(e);
    if (Object.keys(e).length) {
      document.getElementById(e.size ? `${ids}-size` : `${ids}-colours`)?.focus();
      return;
    }
    onNext();
  };

  return (
    <StepLayout
      media={
        <>
          <PieceImage
            image={piece.image}
            alt={piece.imageAlt}
            priority
            sizes="(min-width: 1024px) 480px, 100vw"
            className="h-[262px] rounded-2xl md:h-[360px] lg:h-[480px]"
          />
          {sameTab.length > 1 && (
            <nav aria-label={`Other ${piece.tab.toLowerCase()}`} className="mt-3 flex gap-2">
              {sameTab.map((p) => (
                <Link
                  key={p.slug}
                  href={`/custom-order/${p.slug}`}
                  replace
                  aria-label={p.name}
                  aria-current={p.slug === piece.slug ? "page" : undefined}
                  className={cn(
                    "focus-ring block h-16 w-16 rounded-xl",
                    p.slug === piece.slug && "ring-2 ring-burgundy ring-offset-2 ring-offset-cream",
                  )}
                >
                  <PieceImage image={p.image} alt="" sizes="64px" className="h-16 w-16 rounded-xl" />
                </Link>
              ))}
            </nav>
          )}
        </>
      }
    >
      <h2 id={`${ids}-size-label`} className={fieldLabelClass}>Size</h2>
      <div id={`${ids}-size`} tabIndex={-1} className="focus:outline-none">
        <ChoiceGroup
          label="Size"
          labelId={`${ids}-size-label`}
          options={piece.sizes.map((s) => s.name)}
          value={draft.size}
          onChange={(size) => {
            update({ size });
            setErrors((e) => ({ ...e, size: undefined }));
          }}
        />
      </div>
      <FieldMessage id={`${ids}-size-error`}>{errors.size}</FieldMessage>

      <label htmlFor={`${ids}-colours`} className={fieldLabelClass}>Your colours</label>
      <textarea
        id={`${ids}-colours`}
        value={draft.colours}
        maxLength={COLOURS_MAX}
        placeholder="Type your colours"
        aria-invalid={!!errors.colours}
        aria-describedby={errors.colours ? `${ids}-colours-error` : undefined}
        onChange={(e) => {
          update({ colours: e.target.value });
          setErrors((er) => ({ ...er, colours: undefined }));
        }}
        className={cn(textareaClass, borderFor(!!errors.colours))}
      />
      <FieldMessage id={`${ids}-colours-error`}>{errors.colours}</FieldMessage>

      <h2 id={`${ids}-when`} className={fieldLabelClass}>When?</h2>
      <ChoiceGroup
        label="When"
        labelId={`${ids}-when`}
        options={WHEN_OPTIONS}
        value={draft.when}
        onChange={(when) => update({ when })}
      />

      {/* Optional; filled in when the customer came from the homepage tag. */}
      <h2 id={`${ids}-for`} className={fieldLabelClass}>Who&apos;s it for?</h2>
      <div className="[&>div]:flex-wrap">
        <ChoiceGroup
          label="Who's it for"
          labelId={`${ids}-for`}
          options={FOR_WHO_CHOICES}
          value={draft.forWhom}
          fill={false}
          onChange={(forWhom) => update({ forWhom })}
        />
      </div>

      <ActionBar label={priceLabel} value={price != null ? formatAmount(price) : TBC}>
        <button type="button" onClick={next} className={actionButtonClass}>
          <ActionLabel>Next</ActionLabel>
        </button>
      </ActionBar>
    </StepLayout>
  );
}

/* ── F3: delivery ────────────────────────────────────────────────────────── */

function PieceDelivery({ piece, draft, update, onNext }: {
  piece: CustomPiece;
  draft: CustomOrderDraft;
  update: (p: Partial<CustomOrderDraft>) => void;
  onNext: () => void;
}) {
  const { formatAmount } = useCurrency();
  const ship = draft.ship;
  const setShip = (s: ShipInfo) => update({ ship: s });
  const [touched, setTouched] = useState<Partial<Record<keyof ShipInfo, boolean>>>({});
  const [showAll, setShowAll] = useState(false);
  const errors: ShipErrors = validateShip(ship);
  const fieldError = (k: keyof ShipInfo) => (showAll || touched[k] ? errors[k] : undefined);
  const onBlur = (k: keyof ShipInfo) => setTouched((t) => ({ ...t, [k]: true }));

  // Same rule as checkout: pickup only for a Dublin address; if the address
  // changes away from Dublin, the order goes by post again.
  const pickupEligible = isDublinPickupEligible(ship);
  const method = pickupEligible ? draft.deliveryMethod : "courier";
  const price = sizePriceEUR(piece, draft.size);

  const next = () => {
    setShowAll(true);
    const first = Object.keys(errors)[0] as keyof ShipInfo | undefined;
    if (first) {
      const id = FIELD_IDS[first];
      if (id) document.getElementById(id)?.focus();
      return;
    }
    onNext();
  };

  return (
    <StepLayout
      media={
        <SummaryCard
          image={piece.image}
          alt={piece.imageAlt}
          name={piece.name}
          lines={[`Size: ${draft.size}`, colourLine(draft.colours)]}
        />
      }
    >
      <div className="mt-4 lg:mt-0">
        <div role="group" aria-label="Delivery method" className="flex gap-2">
          <button
            type="button"
            aria-pressed={method === "courier"}
            onClick={() => update({ deliveryMethod: "courier" })}
            className={cn(choiceClass(method === "courier"), "min-w-0 flex-1")}
          >
            Post
          </button>
          <button
            type="button"
            aria-pressed={method === "pickup"}
            aria-disabled={!pickupEligible}
            onClick={() => {
              if (pickupEligible) update({ deliveryMethod: "pickup" });
            }}
            className={cn(
              choiceClass(method === "pickup"),
              "min-w-0 flex-1",
              !pickupEligible && "cursor-not-allowed text-stone hover:bg-white",
            )}
          >
            Pick up in Dublin
          </button>
        </div>
        <p className="mt-1.5 font-body text-xs leading-[18px] text-stone">
          {pickupEligible
            ? "Your address is in Dublin, so you can pick up for free."
            : "Free pickup is offered when your address is in Dublin."}
        </p>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field id="co-fn" label="First Name" placeholder="e.g. Jane" autoComplete="given-name"
               value={ship.firstName} onChange={(v) => setShip({ ...ship, firstName: v })}
               onBlur={() => onBlur("firstName")} error={fieldError("firstName")} />
        <Field id="co-ln" label="Last Name" placeholder="e.g. Smith" autoComplete="family-name"
               value={ship.lastName} onChange={(v) => setShip({ ...ship, lastName: v })}
               onBlur={() => onBlur("lastName")} error={fieldError("lastName")} />
        <Field id="co-em" label="Email Address" type="email" inputMode="email" autoComplete="email"
               placeholder="e.g. jane@example.com"
               value={ship.email} onChange={(v) => setShip({ ...ship, email: v })}
               onBlur={() => onBlur("email")} error={fieldError("email")} span2 />
        <Field id="co-ph" label="Phone (for delivery updates)" type="tel" inputMode="tel" autoComplete="tel"
               placeholder="e.g. +353 87 000 0000"
               value={ship.phone} onChange={(v) => setShip({ ...ship, phone: v })}
               onBlur={() => onBlur("phone")} error={fieldError("phone")} span2 />
        <Field id="co-addr" label="Street Address" autoComplete="address-line1" placeholder="e.g. 12 Willow Lane"
               value={ship.address} onChange={(v) => setShip({ ...ship, address: v })}
               onBlur={() => onBlur("address")} error={fieldError("address")} span2 />
        <Field id="co-city" label="City / Town" autoComplete="address-level2" placeholder="e.g. Dublin"
               value={ship.city} onChange={(v) => setShip({ ...ship, city: v })}
               onBlur={() => onBlur("city")} error={fieldError("city")} />
        <Field id="co-pc" label="Eircode or postcode" autoComplete="postal-code" placeholder="e.g. D02 AF30"
               value={ship.postcode} onChange={(v) => setShip({ ...ship, postcode: v })}
               onBlur={() => onBlur("postcode")} error={fieldError("postcode")} />
        <SelectField id="co-country" label="Country" value={ship.country}
                     onChange={(v) => setShip({ ...ship, country: v })}
                     onBlur={() => onBlur("country")} error={fieldError("country")}
                     options={COUNTRY_OPTIONS} span2 />
      </div>

      <ActionBar label={draft.size || "Price"} value={price != null ? formatAmount(price) : TBC}>
        <button type="button" onClick={next} className={actionButtonClass}>
          <ActionLabel>Next</ActionLabel>
        </button>
      </ActionBar>
    </StepLayout>
  );
}

/** The ids of the delivery fields, to move focus to the first error. */
const FIELD_IDS: Partial<Record<keyof ShipInfo, string>> = {
  firstName: "co-fn", lastName: "co-ln", email: "co-em", phone: "co-ph",
  address: "co-addr", city: "co-city", postcode: "co-pc", country: "co-country",
};

/* ── F4: payment ─────────────────────────────────────────────────────────── */

function PiecePayment({ piece, draft }: { piece: CustomPiece; draft: CustomOrderDraft }) {
  const { formatAmount } = useCurrency();
  const ids = useId();
  const [agreed, setAgreed] = useState(false);
  const [termsError, setTermsError] = useState("");

  const pickup = isDublinPickupEligible(draft.ship) && draft.deliveryMethod === "pickup";
  const piecePrice = sizePriceEUR(piece, draft.size);
  const deliveryPrice: number | null = pickup
    ? 0
    : piece.shippingWeightGrams != null
      ? calculateShipping([{ quantity: 1, shippingWeightGrams: piece.shippingWeightGrams, productName: piece.name }], draft.ship.country).priceEUR
      : null;
  const total = piecePrice != null && deliveryPrice != null ? piecePrice + deliveryPrice : null;
  const deliveryText = deliveryPrice == null ? TBC : deliveryPrice === 0 ? "Free" : formatAmount(deliveryPrice);

  const pay = () => {
    if (!agreed) {
      setTermsError("Please agree to the terms before you pay.");
      document.getElementById(`${ids}-terms`)?.focus();
      return;
    }
    // Card payment for custom pieces is wired up with the backend (Phase 2).
  };

  return (
    <StepLayout
      media={
        <SummaryCard
          image={piece.image}
          alt={piece.imageAlt}
          name={piece.name}
          lines={[`Size: ${draft.size}`, colourLine(draft.colours)]}
        />
      }
    >
      <dl className="mt-3 flex flex-col gap-2 rounded-2xl bg-white px-4 py-3.5 font-body text-[13px] leading-[19px] text-brown lg:mt-0">
        <div className="flex justify-between gap-3">
          <dt>Size: {draft.size}</dt>
          <dd>{piecePrice != null ? formatAmount(piecePrice) : TBC}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt>{pickup ? "Dublin pickup" : "Delivery"}</dt>
          <dd>{deliveryText}</dd>
        </div>
        <div className="flex justify-between gap-3 border-t border-line pt-2 text-[15px] font-medium leading-[21px]">
          <dt>Total</dt>
          <dd>{total != null ? formatAmount(total) : TBC}</dd>
        </div>
      </dl>

      <h2 className={fieldLabelClass}>Card</h2>
      {CUSTOM_ORDER_PAYMENTS_OPEN ? (
        // Phase 2: Stripe's Payment Element goes here, as in the checkout.
        <div className="rounded-xl border border-[#7A6A62] bg-white p-4 font-body text-[13px] text-stone">
          Stripe card form
        </div>
      ) : (
        <p className="rounded-xl bg-peach px-4 py-3 font-body text-[13px] leading-[19px] text-brown">
          Card payment for custom pieces isn&apos;t open yet. Nothing will be charged.
        </p>
      )}

      <div className="mt-4 flex min-h-12 items-center gap-3">
        <input
          id={`${ids}-terms`}
          type="checkbox"
          checked={agreed}
          onChange={(e) => {
            setAgreed(e.target.checked);
            setTermsError("");
          }}
          aria-invalid={!!termsError}
          aria-describedby={termsError ? `${ids}-terms-error` : undefined}
          className="h-6 w-6 shrink-0 accent-burgundy"
        />
        <label htmlFor={`${ids}-terms`} className="font-body text-[13px] leading-[19px] text-brown">
          I agree to the{" "}
          {CUSTOM_ORDER_TERMS_HREF ? (
            <Link href={CUSTOM_ORDER_TERMS_HREF} target="_blank" className="font-medium text-burgundy underline hover:text-burgundy-dark">
              terms and conditions
            </Link>
          ) : (
            "terms and conditions"
          )}
        </label>
      </div>
      <FieldMessage id={`${ids}-terms-error`}>{termsError}</FieldMessage>

      <ActionBar label="Total" value={total != null ? formatAmount(total) : TBC}>
        <button
          type="button"
          onClick={pay}
          disabled={!CUSTOM_ORDER_PAYMENTS_OPEN}
          className={actionButtonClass}
        >
          <ActionLabel>Pay</ActionLabel>
        </button>
      </ActionBar>
    </StepLayout>
  );
}

/* ── F2b: Something else, your idea ──────────────────────────────────────── */

function OtherIdea({ draft, update, onNext }: {
  draft: CustomOrderDraft;
  update: (p: Partial<CustomOrderDraft>) => void;
  onNext: () => void;
}) {
  const ids = useId();
  const [error, setError] = useState("");

  const next = () => {
    if (!draft.note.trim()) {
      setError("Tell us what you have in mind so we can help.");
      document.getElementById(`${ids}-idea`)?.focus();
      return;
    }
    onNext();
  };

  return (
    <StepLayout
      media={
        <PieceImage
          image={OTHER_IMAGE}
          alt={OTHER_IMAGE_ALT}
          priority
          sizes="(min-width: 1024px) 480px, 100vw"
          className="h-[262px] rounded-2xl md:h-[360px] lg:h-[480px]"
        />
      }
    >
      <label htmlFor={`${ids}-idea`} className={fieldLabelClass}>Your idea</label>
      <textarea
        id={`${ids}-idea`}
        value={draft.note}
        maxLength={IDEA_MAX}
        placeholder="A cushion for my sofa, about 45cm"
        aria-invalid={!!error}
        aria-describedby={error ? `${ids}-idea-error` : undefined}
        onChange={(e) => {
          update({ note: e.target.value });
          setError("");
        }}
        className={cn(textareaClass, borderFor(!!error))}
      />
      <FieldMessage id={`${ids}-idea-error`}>{error}</FieldMessage>

      <label htmlFor={`${ids}-colours`} className={fieldLabelClass}>Your colours</label>
      <textarea
        id={`${ids}-colours`}
        value={draft.colours}
        maxLength={COLOURS_MAX}
        placeholder="Type your colours"
        onChange={(e) => update({ colours: e.target.value })}
        className={cn(textareaClass, borderFor(false))}
      />

      <h2 id={`${ids}-when`} className={fieldLabelClass}>When?</h2>
      <ChoiceGroup label="When" labelId={`${ids}-when`} options={WHEN_OPTIONS} value={draft.when} onChange={(when) => update({ when })} />

      <ActionBar label="Price" value="Sent by email">
        <button type="button" onClick={next} className={actionButtonClass}>
          <ActionLabel>Next</ActionLabel>
        </button>
      </ActionBar>
    </StepLayout>
  );
}

/* ── F3b: Something else, your details ───────────────────────────────────── */

function OtherDetails({ draft, update, onSent }: {
  draft: CustomOrderDraft;
  update: (p: Partial<CustomOrderDraft>) => void;
  onSent: (name: string, email: string) => void;
}) {
  const ids = useId();
  const [errors, setErrors] = useState<{ name?: string; email?: string; note?: string; send?: string }>({});
  const [sending, setSending] = useState(false);

  const send = async () => {
    if (sending) return;
    const e: typeof errors = {};
    if (!draft.name.trim()) e.name = "Tell us your name.";
    if (!draft.email.trim()) e.email = "Enter your email, so we can send your price.";
    else if (!EMAIL_PATTERN.test(draft.email.trim())) e.email = "Enter a valid email address.";
    if (!draft.note.trim()) e.note = "Tell us what you have in mind so we can help.";
    setErrors(e);
    const first = e.name ? "name" : e.email ? "email" : e.note ? "note" : null;
    if (first) {
      document.getElementById(`${ids}-${first}`)?.focus();
      return;
    }

    const description = [
      draft.note.trim(),
      "",
      `Colours: ${draft.colours.trim() || "Not given"}`,
      `When: ${draft.when}`,
    ].join("\n");

    setSending(true);
    try {
      const res = await fetch("/api/custom-order-request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: draft.name.trim(),
          contact: draft.email.trim(),
          category: "Something else",
          description,
        }),
      });
      if (!res.ok) throw new Error(String(res.status));
      onSent(draft.name.trim(), draft.email.trim());
    } catch {
      setErrors({ send: "We couldn't send your request. Please try again." });
      setSending(false);
    }
  };

  return (
    <StepLayout
      media={
        <SummaryCard
          image={OTHER_IMAGE}
          alt={OTHER_IMAGE_ALT}
          eyebrow={`Handmade for ${draft.name.trim() || "you"}`}
          name="Something else"
          lines={[colourLine(draft.colours), whenLine(draft.when)]}
        />
      }
    >
      <label htmlFor={`${ids}-name`} className={fieldLabelClass}>Your name</label>
      <input
        id={`${ids}-name`}
        type="text"
        autoComplete="name"
        maxLength={100}
        value={draft.name}
        placeholder="e.g. Sarah"
        aria-invalid={!!errors.name}
        aria-describedby={errors.name ? `${ids}-name-error` : undefined}
        onChange={(e) => {
          update({ name: e.target.value });
          setErrors((er) => ({ ...er, name: undefined }));
        }}
        className={cn(textInputClass, borderFor(!!errors.name))}
      />
      <FieldMessage id={`${ids}-name-error`}>{errors.name}</FieldMessage>

      <label htmlFor={`${ids}-email`} className={fieldLabelClass}>Email</label>
      <input
        id={`${ids}-email`}
        type="email"
        inputMode="email"
        autoComplete="email"
        required
        maxLength={200}
        value={draft.email}
        placeholder="We'll send your price here"
        aria-invalid={!!errors.email}
        aria-describedby={errors.email ? `${ids}-email-error` : undefined}
        onChange={(e) => {
          update({ email: e.target.value });
          setErrors((er) => ({ ...er, email: undefined }));
        }}
        className={cn(textInputClass, borderFor(!!errors.email))}
      />
      <FieldMessage id={`${ids}-email-error`}>{errors.email}</FieldMessage>

      <label htmlFor={`${ids}-note`} className={fieldLabelClass}>Your idea</label>
      <textarea
        id={`${ids}-note`}
        value={draft.note}
        maxLength={IDEA_MAX}
        placeholder="Size, who it's for, a name to add"
        aria-invalid={!!errors.note}
        aria-describedby={errors.note ? `${ids}-note-error` : undefined}
        onChange={(e) => {
          update({ note: e.target.value });
          setErrors((er) => ({ ...er, note: undefined }));
        }}
        className={cn(textareaClass, borderFor(!!errors.note))}
      />
      <FieldMessage id={`${ids}-note-error`}>{errors.note}</FieldMessage>

      <p role="alert" className="mt-3 font-body text-[13px] text-error empty:hidden">{errors.send}</p>

      <ActionBar value="We'll email your price">
        <button type="button" onClick={send} disabled={sending} aria-busy={sending} className={actionButtonClass}>
          <ActionLabel>{sending ? "Sending…" : "Send request"}</ActionLabel>
        </button>
      </ActionBar>
    </StepLayout>
  );
}

/* ── Request sent ────────────────────────────────────────────────────────── */

function Sent({ name, email }: { name: string; email: string }) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => headingRef.current?.focus(), []);
  return (
    <div className="page-container max-w-xl py-12 text-center">
      <h1 ref={headingRef} tabIndex={-1} className="font-heading text-2xl font-semibold text-brown focus:outline-none">
        Thank you, {name}.
      </h1>
      <p className="mt-3 font-body text-base text-brown">
        We have your idea. We&apos;ll email your price to <strong className="break-all">{email}</strong>.
      </p>
      <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
        <Button href="/products">Shop handmade</Button>
        <Button href="/custom-order" variant="secondary">See custom pieces</Button>
      </div>
    </div>
  );
}
