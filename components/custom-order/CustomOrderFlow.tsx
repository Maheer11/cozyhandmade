"use client";

// The custom order steps (chosen design, 2026-12-24):
//
//   a piece          F2 details (size, colours, when) → your details → request sent
//   Something else   F2b your idea → your details → request sent
//
// The owner answers a request with a payment link (Admin → Custom orders).
//
// The step is in the URL (?step=…) through history.pushState, so the
// browser's Back button steps back too. What the customer types is kept in
// sessionStorage (lib/custom-order/draft), so going back or reloading keeps it.
//
// F3 uses the checkout's own fields and rules (components/checkout/fields,
// lib/checkout/address) and its Dublin pickup rule (isDublinPickupEligible):
// pickup is only offered for a Dublin address, and the address stays.
//
// Delivery (F3) and payment (F4) are for paying for a piece straight away, once
// pieces have fixed prices: they only appear when CUSTOM_ORDER_PAYMENTS_OPEN is
// true. No price is ever shown as €0.00.

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import {
  CUSTOM_ORDER_PAYMENTS_OPEN,
  WHEN_OPTIONS,
  lowestPriceEUR,
  sizePriceEUR,
  type CustomPiece,
} from "@/config/custom-pieces";
import { Field, SelectField } from "@/components/checkout/fields";
import { COUNTRY_OPTIONS, validateShip, type ShipErrors, type ShipInfo } from "@/lib/checkout/address";
import { calculateShipping, isDublinPickupEligible } from "@/lib/checkout/shipping";
import { clearDraft, loadDraft, saveDraft, type CustomOrderDraft } from "@/lib/custom-order/draft";
import {
  REQUEST_LIMITS,
  deliveryCountry,
  sendRequest,
  validateContact,
  type ContactErrors,
  type CustomRequestPayload,
} from "@/lib/custom-order/contact";
import { useCurrency } from "@/lib/currency/CurrencyContext";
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
  textareaClass,
} from "./ui";
import ContactFields, { focusFirstContactError } from "./ContactFields";
import RequestSent from "./RequestSent";
import TermsAgreement from "./TermsAgreement";

const PAY_STEPS = ["details", "delivery", "payment"] as const;
const REQUEST_STEPS = ["details", "send"] as const;
type Step = (typeof PAY_STEPS)[number] | (typeof REQUEST_STEPS)[number];

const COLOURS_MAX = 200;
const IDEA_MAX = 2000;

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
  const steps: readonly Step[] = piece && CUSTOM_ORDER_PAYMENTS_OPEN ? PAY_STEPS : REQUEST_STEPS;

  const router = useRouter();
  const searchParams = useSearchParams();
  const [draft, setDraft] = useState<CustomOrderDraft>(() => loadDraft(slug));
  const [sent, setSent] = useState<{ payload: CustomRequestPayload; reference: string } | null>(null);
  // How many steps this page pushed onto the history, so Back can pop them.
  const pushed = useRef(0);

  useEffect(() => {
    if (!sent) saveDraft(slug, draft);
  }, [slug, draft, sent]);

  const update = (patch: Partial<CustomOrderDraft>) => setDraft((d) => ({ ...d, ...patch }));

  // A later step needs the earlier ones done; otherwise show the first step
  // (e.g. someone opens ?step=payment directly, or storage was cleared).
  const detailsOk = piece ? !!draft.size && !!draft.colours.trim() : !!draft.note.trim();
  const deliveryOk = Object.keys(validateShip(draft.ship)).length === 0;
  const requested = searchParams.get("step") as Step | null;
  let step: Step = "details";
  if (requested && (steps as readonly string[]).includes(requested)) {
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
  const stepLabel = `${stepNumber} of ${steps.length}`;

  if (sent) return <RequestSent payload={sent.payload} reference={sent.reference} />;

  const title =
    step === "details" ? piece?.name ?? "Something else"
      : step === "send" ? "Your details" : step === "delivery" ? "Delivery" : "Payment";

  return (
    <div className="page-container max-w-xl pb-32 pt-2 lg:max-w-5xl lg:pb-16">
      <StepHeader title={title} stepLabel={stepLabel} onBack={back} />
      {step === "send" ? (
        <YourDetails
          piece={piece}
          draft={draft}
          update={update}
          onSent={(payload, reference) => {
            clearDraft(slug);
            setSent({ payload, reference });
          }}
        />
      ) : !piece ? (
        <OtherIdea draft={draft} update={update} onNext={() => goTo("send")} />
      ) : step === "details" ? (
        <PieceDetails piece={piece} sameTab={sameTab} draft={draft} update={update} onNext={() => goTo(steps[1])} />
      ) : step === "delivery" ? (
        <PieceDelivery piece={piece} draft={draft} update={update} onNext={() => goTo("payment")} />
      ) : (
        <PiecePayment piece={piece} draft={draft} />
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
    // Paying straight away is wired up once pieces have fixed prices.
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
        // Stripe's card form goes here (components/checkout/StripeCardForm).
        <div className="rounded-xl border border-[#7A6A62] bg-white p-4 font-body text-[13px] text-stone">
          Stripe card form
        </div>
      ) : (
        <p className="rounded-xl bg-peach px-4 py-3 font-body text-[13px] leading-[19px] text-brown">
          Card payment for custom pieces isn&apos;t open yet. Nothing will be charged.
        </p>
      )}

      <TermsAgreement
        id={`${ids}-terms`}
        checked={agreed}
        error={termsError}
        onChange={(on) => {
          setAgreed(on);
          setTermsError("");
        }}
      />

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

      <ActionBar label="Price" value="Sent to you">
        <button type="button" onClick={next} className={actionButtonClass}>
          <ActionLabel>Next</ActionLabel>
        </button>
      </ActionBar>
    </StepLayout>
  );
}

/* ── Your details, then send ─────────────────────────────────────────────── */

function YourDetails({ piece, draft, update, onSent }: {
  piece: CustomPiece | null;
  draft: CustomOrderDraft;
  update: (p: Partial<CustomOrderDraft>) => void;
  onSent: (payload: CustomRequestPayload, reference: string) => void;
}) {
  const ids = useId();
  const [errors, setErrors] = useState<ContactErrors>({});
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState("");
  const contact = draft.contact;

  const send = async () => {
    if (sending) return;
    const problems = validateContact(contact);
    setErrors(problems);
    if (Object.keys(problems).length > 0) {
      focusFirstContactError(problems);
      return;
    }
    const payload: CustomRequestPayload = {
      name: contact.name.trim(),
      email: contact.email.trim(),
      whatsapp: contact.whatsapp.trim(),
      country: deliveryCountry(contact),
      pieceSlug: piece?.slug ?? "",
      pieceName: piece?.name ?? "Something else",
      size: piece ? draft.size : "",
      colours: draft.colours.trim(),
      neededBy: draft.when,
      forWhom: "",
      notes: draft.note.trim().slice(0, REQUEST_LIMITS.notes),
    };
    setSending(true);
    setSendError("");
    const result = await sendRequest(payload);
    setSending(false);
    if (result.ok) onSent(payload, result.reference);
    else setSendError(result.error);
  };

  return (
    <StepLayout
      media={
        <SummaryCard
          image={piece ? piece.image : OTHER_IMAGE}
          alt={piece ? piece.imageAlt : OTHER_IMAGE_ALT}
          eyebrow={`Handmade for ${contact.name.trim() || "you"}`}
          name={piece?.name ?? "Something else"}
          lines={[...(piece ? [`Size: ${draft.size}`] : []), colourLine(draft.colours), whenLine(draft.when)]}
        />
      }
    >
      <ContactFields
        value={contact}
        errors={errors}
        onChange={(patch) => {
          update({ contact: { ...contact, ...patch } });
          setErrors((e) => ({ ...e, ...Object.fromEntries(Object.keys(patch).map((k) => [k, undefined])) }));
        }}
      />

      {piece && (
        <>
          <label htmlFor={`${ids}-note`} className={fieldLabelClass}>
            Anything we should know? <span className="font-normal text-stone">(optional)</span>
          </label>
          <textarea
            id={`${ids}-note`}
            value={draft.note}
            maxLength={IDEA_MAX}
            placeholder="A name to add, who it's for"
            onChange={(e) => update({ note: e.target.value })}
            className={cn(textareaClass, borderFor(false))}
          />
        </>
      )}

      <p role="alert" className="mt-3 font-body text-[13px] text-error empty:hidden">{sendError}</p>

      <ActionBar value="Nothing to pay now">
        <button type="button" onClick={send} disabled={sending} aria-busy={sending} className={actionButtonClass}>
          <ActionLabel>{sending ? "Sending…" : "Send request"}</ActionLabel>
        </button>
      </ActionBar>
    </StepLayout>
  );
}
