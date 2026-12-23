"use client";

import { useEffect, useId, useRef, useState } from "react";
import Image from "next/image";
import Button from "@/components/ui/Button";
import { cn } from "@/components/ui/cn";
import TagSelect from "@/components/home/TagSelect";
import {
  CUSTOM_ORDER_LIMITS,
  customOrderRows,
  defaultChoices,
  type CustomOrderChoices,
  type CustomOrderRowKey,
} from "@/config/custom-order";
import {
  buildPayload,
  buildRequestSentence,
  buildWhatsAppMessage,
  isSomethingElse,
  missingFields,
  type CustomOrderField,
} from "@/lib/custom-order/message";
import { useCustomOrderSend } from "@/lib/custom-order/useCustomOrderSend";
import { whatsappLink } from "@/lib/social-links";
import customOrderArt from "@/public/images/custom-order-bg.png";

/**
 * Phone/tablet homepage hero (below lg; docs/DESIGN.md §5): a two-step custom
 * order form shaped like a shop tag, over the brand artwork on a peach panel.
 *
 *   Step 1: four selectors that read as one sentence (config/custom-order.ts).
 *   Step 2: name, contact and a note, a live summary, and "Send on WhatsApp",
 *           which opens WhatsApp and emails the shop a copy, exactly like
 *           /custom-order (useCustomOrderSend).
 *
 * Followed by the brown "How a custom order works" card.
 */

const ERRORS: Record<CustomOrderField, string> = {
  name: "Please add your name.",
  contact: "Please add an email or phone number, so we can reply.",
  note: "Please tell us what you'd like us to make.",
};

/** Same look as the primary Button, as a real link (it opens WhatsApp). */
const SEND_LINK =
  "focus-ring mt-5 inline-flex h-13.5 w-full items-center justify-center gap-2 rounded-button bg-burgundy px-7 " +
  "font-body text-sm font-semibold text-white transition-colors duration-150 " +
  "hover:bg-burgundy-dark active:bg-burgundy-dark";

const FIELD =
  "block w-full rounded-tile border bg-white px-4 font-body text-base text-brown placeholder:text-stone " +
  "focus:outline-none focus:ring-1";
const FIELD_OK = "border-stone focus:border-brown focus:ring-brown";
const FIELD_ERROR = "border-error ring-1 ring-error focus:ring-error";

export default function CustomOrderHero() {
  const id = useId();
  const [step, setStep] = useState<1 | 2>(1);
  const [choices, setChoices] = useState<CustomOrderChoices>(defaultChoices);
  const [openRow, setOpenRow] = useState<CustomOrderRowKey | null>(null);
  const [name, setName] = useState("");
  const [contact, setContact] = useState("");
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<Partial<Record<CustomOrderField, boolean>>>({});

  const stepOneHeading = useRef<HTMLHeadingElement>(null);
  const stepTwoHeading = useRef<HTMLHeadingElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const contactRef = useRef<HTMLInputElement>(null);
  const noteRef = useRef<HTMLTextAreaElement>(null);
  function focusField(field: CustomOrderField) {
    ({ name: nameRef, contact: contactRef, note: noteRef })[field].current?.focus();
  }
  const sendCopy = useCustomOrderSend();

  // After Next / Back, move focus to the new step's heading (not on page load).
  const moved = useRef(false);
  useEffect(() => {
    if (!moved.current) return;
    (step === 2 ? stepTwoHeading : stepOneHeading).current?.focus();
  }, [step]);

  function goTo(next: 1 | 2) {
    moved.current = true;
    setOpenRow(null);
    setStep(next);
  }

  const somethingElse = isSomethingElse(choices);
  const details = { choices, name, contact, note };
  const message = buildWhatsAppMessage(details);

  function editField(field: CustomOrderField, value: string) {
    ({ name: setName, contact: setContact, note: setNote })[field](value);
    if (errors[field] && value.trim()) setErrors((e) => ({ ...e, [field]: false }));
  }

  function fieldProps(field: CustomOrderField) {
    return {
      id: `${id}-${field}`,
      "aria-invalid": errors[field] || undefined,
      "aria-describedby": errors[field] ? `${id}-${field}-error` : undefined,
    };
  }

  function errorText(field: CustomOrderField) {
    return errors[field] ? (
      <p id={`${id}-${field}-error`} className="mt-1.5 text-sm font-medium text-error">
        {ERRORS[field]}
      </p>
    ) : null;
  }

  const noteField = (
    <div className={somethingElse ? "" : "mt-3.5"}>
      <label htmlFor={`${id}-note`} className="mb-1.5 block text-[15px] font-medium text-brown">
        {somethingElse ? (
          "What would you like us to make?"
        ) : (
          <>
            Anything else? <span className="font-normal text-stone">(optional)</span>
          </>
        )}
      </label>
      <textarea
        ref={noteRef}
        {...fieldProps("note")}
        required={somethingElse}
        value={note}
        maxLength={CUSTOM_ORDER_LIMITS.note}
        onChange={(e) => editField("note", e.target.value)}
        placeholder={somethingElse ? "The piece, its size, who it's for" : "Size, who it's for, a name to add"}
        rows={3}
        className={cn(FIELD, "h-18 resize-none py-3 leading-6", errors.note ? FIELD_ERROR : FIELD_OK)}
      />
      {errorText("note")}
    </div>
  );

  return (
    <>
      {step === 1 ? (
        <section aria-labelledby={`${id}-title`}>
          {/* The artwork at its own shape (never cropped), capped at half its
              pixel width so it stays sharp on tablets; the peach fills the
              sides. The space below it is where the tag's top overlaps. */}
          <div className="rounded-b-block bg-peach pb-27">
            <Image
              src={customOrderArt}
              alt=""
              loading="eager"
              fetchPriority="high"
              // Hidden from lg (the desktop hero shows instead): ask for the
              // smallest file there.
              sizes="(min-width: 1024px) 1px, (min-width: 525px) 525px, 100vw"
              className="mx-auto block h-auto w-full max-w-131.25"
            />
          </div>

          <div className="relative -mt-24.5 px-4">
            <div className="relative mx-auto max-w-120">
              {/* The tag's shape is its own layer, so an open list is never
                  clipped by the cut corners. */}
              <div aria-hidden="true" className="absolute inset-0 drop-shadow-[0_8px_20px_rgba(77,24,8,0.18)]">
                <div className="h-full bg-white [clip-path:polygon(44px_0,calc(100%-44px)_0,100%_44px,100%_100%,0_100%,0_44px)]" />
              </div>

              <div className="relative px-5.5 pb-6 pt-5">
                {/* The tag's ring hole. */}
                <div aria-hidden="true" className="mx-auto mb-2.5 h-4.5 w-4.5 rounded-full border-4 border-[#C98A4B] bg-brown" />
                <h2
                  ref={stepOneHeading}
                  id={`${id}-title`}
                  tabIndex={-1}
                  className="text-center font-heading text-[23px] font-normal leading-7 text-brown focus:outline-none"
                >
                  Have it made for you
                </h2>

                <div className="mt-3.5 flex flex-col gap-2">
                  {customOrderRows.map((row) => (
                    <TagSelect
                      key={row.key}
                      label={row.label}
                      options={row.options}
                      value={choices[row.key]}
                      columns={row.key === "colour" ? 2 : 1}
                      open={openRow === row.key}
                      onOpenChange={(open) => setOpenRow((current) => (open ? row.key : current === row.key ? null : current))}
                      onChange={(value) => setChoices((c) => ({ ...c, [row.key]: value }))}
                    />
                  ))}
                </div>

                <Button fullWidth className="mt-5 h-13.5" onClick={() => goTo(2)}>
                  Ask for this piece
                </Button>
                <p className="mt-2.5 text-balance text-center text-sm text-stone">
                  We&apos;ll talk it through on WhatsApp before you order.
                </p>
              </div>
            </div>
          </div>
        </section>
      ) : (
        <section aria-labelledby={`${id}-reply`} className="mx-auto max-w-120 px-4 pt-3">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => goTo(1)}
              className="focus-ring -ml-1 min-h-11 px-1 font-body text-sm font-medium text-burgundy"
            >
              ← Back
            </button>
            <span className="text-sm text-stone">Step 2 of 2</span>
          </div>
          <h2
            ref={stepTwoHeading}
            id={`${id}-reply`}
            tabIndex={-1}
            className="mb-4.5 mt-1.5 font-heading text-[23px] font-normal leading-7 text-brown focus:outline-none"
          >
            Where should we reply?
          </h2>

          {somethingElse && <div className="mb-3.5">{noteField}</div>}

          <label htmlFor={`${id}-name`} className="mb-1.5 block text-[15px] font-medium text-brown">
            Your name
          </label>
          <input
            ref={nameRef}
            {...fieldProps("name")}
            type="text"
            required
            autoComplete="name"
            value={name}
            maxLength={CUSTOM_ORDER_LIMITS.name}
            onChange={(e) => editField("name", e.target.value)}
            placeholder="e.g. Sarah"
            className={cn(FIELD, "h-12.5", errors.name ? FIELD_ERROR : FIELD_OK)}
          />
          {errorText("name")}

          <label htmlFor={`${id}-contact`} className="mb-1.5 mt-3.5 block text-[15px] font-medium text-brown">
            Email or phone
          </label>
          <input
            ref={contactRef}
            {...fieldProps("contact")}
            type="text"
            required
            value={contact}
            maxLength={CUSTOM_ORDER_LIMITS.contact}
            onChange={(e) => editField("contact", e.target.value)}
            placeholder="So we know where to reach you"
            className={cn(FIELD, "h-12.5", errors.contact ? FIELD_ERROR : FIELD_OK)}
          />
          {errorText("contact")}

          {!somethingElse && noteField}

          <div className="mt-4 rounded-card bg-peach px-5 py-3.5">
            <h3 className="mb-2 font-heading text-[17px] font-normal text-brown">Your request</h3>
            <p aria-live="polite" className="whitespace-pre-line text-[15px] leading-5.5 text-brown">
              {buildRequestSentence(choices)}
              {note.trim() ? `\n${note.trim()}` : ""}
            </p>
          </div>

          <a
            href={whatsappLink(message)}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => {
              const missing = missingFields(details);
              if (missing.length > 0) {
                e.preventDefault();
                setErrors(Object.fromEntries(missing.map((f) => [f, true])));
                focusField(missing[0]);
                return;
              }
              // WhatsApp opens through the link itself; this emails the shop.
              sendCopy(buildPayload(details));
            }}
            className={SEND_LINK}
          >
            Send on WhatsApp
          </a>
          <p className="mt-2.5 text-center text-sm text-stone">
            Nothing to pay yet. We&apos;ll reply to talk it through.
          </p>
        </section>
      )}

      <section
        aria-labelledby={`${id}-how`}
        className="mx-4 mb-8 mt-8 rounded-[1.75rem] bg-brown px-5 py-6 text-milk sm:mx-auto sm:max-w-120"
      >
        <h2 id={`${id}-how`} className="mb-3.5 font-heading text-[19px] font-normal leading-6 text-milk">
          How a custom order works
        </h2>
        <ol className="flex list-decimal flex-col gap-2.5 pl-5.5 text-[15px] leading-5.5">
          <li>Tell us the piece, colours and date.</li>
          <li>We agree the details and price on WhatsApp.</li>
          <li>We make it by hand in Ireland.</li>
        </ol>
      </section>
    </>
  );
}
