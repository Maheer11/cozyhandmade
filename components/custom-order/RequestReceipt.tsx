"use client";

import Link from "next/link";
import { useId, useRef, useState, useSyncExternalStore } from "react";
import CoziLogo from "@/components/CoziLogo";
import { cn } from "@/components/ui/cn";
import {
  CUSTOM_REQUEST_LINES,
  CUSTOM_REQUEST_NOTE_MAX,
  type CustomRequestField,
} from "@/config/custom-order";
import { CUSTOM_ORDER_TERMS, CUSTOM_ORDER_TERMS_SHORT } from "@/config/custom-order-terms";
import {
  EMPTY_CONTACT,
  sendRequest,
  validateContact,
  type ContactErrors,
  type CustomRequestPayload,
  type RequestContact,
} from "@/lib/custom-order/contact";
import {
  buildPayload,
  cleanRequest,
  clearRequest,
  loadRequest,
  missingLines,
  receiptRows,
  saveRequest,
  type CustomRequest,
} from "@/lib/custom-order/request";
import ContactFields, { focusFirstContactError } from "./ContactFields";
import RequestSent from "./RequestSent";

// /custom-order/request (owner's decisions, 2026-12-26): what the customer
// typed on the homepage tag, as a Cozi receipt, with NO product photo (a
// photo reads as "this is what you'll get"). No sizes or other choices here:
// everything was typed on the tag, and can be edited on this page. Then "Your
// details" and "Send request", which saves it for the shop; WhatsApp is offered
// afterwards. Nothing is paid here: the owner replies with a payment link.

const subscribeNoop = () => () => {};
/** True after hydration: the request lives in sessionStorage, which the server can't see. */
function useIsClient(): boolean {
  return useSyncExternalStore(subscribeNoop, () => true, () => false);
}

const INPUT =
  "block h-12 w-full rounded-[4px] bg-white px-3.5 font-body text-base text-brown placeholder:text-stone focus:outline-none";
const INPUT_OK = "border border-stone focus:border-2 focus:border-brown focus:px-[13px]";
const INPUT_ERROR = "border-2 border-error px-[13px]";
const LABEL = "mb-1.5 mt-4 block font-body text-[13px] font-medium text-brown";

const REQUEST_ERRORS: Partial<Record<CustomRequestField, string>> = {
  piece: "Tell us what you'd like us to make.",
  colours: "Tell us your colours.",
};

export default function RequestReceipt() {
  const isClient = useIsClient();
  // Same height as the receipt, so nothing jumps when it appears.
  if (!isClient) return <div aria-hidden="true" className="h-[520px]" />;
  return <RequestBody />;
}

function RequestBody() {
  const id = useId();
  const [request, setRequest] = useState<CustomRequest | null>(() => loadRequest());
  const [editing, setEditing] = useState(false);
  const [contact, setContact] = useState<RequestContact>(EMPTY_CONTACT);
  const [contactErrors, setContactErrors] = useState<ContactErrors>({});
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<Record<string, boolean>>({});
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState("");
  const [sent, setSent] = useState<{ payload: CustomRequestPayload; reference: string } | null>(null);
  const fields = useRef<Record<string, HTMLInputElement | null>>({});
  // The date the receipt was made; fixed for the visit.
  const [today] = useState(() =>
    new Date().toLocaleDateString("en-IE", { day: "numeric", month: "short", year: "numeric" }),
  );

  if (sent) return <RequestSent payload={sent.payload} reference={sent.reference} />;

  if (!request) {
    return (
      <div className="py-16 text-center">
        <h1 className="font-heading text-2xl font-semibold uppercase text-brown">Your request</h1>
        <p className="mx-auto mt-3 max-w-sm font-body text-sm leading-[22px] text-brown">
          There&apos;s nothing here yet. Tell us what you&apos;d like us to make, and it will show up here.
        </p>
        <Link href="/" className="focus-ring mt-6 inline-flex h-12 items-center rounded-[4px] bg-burgundy px-6 font-body text-[13px] font-semibold uppercase tracking-[0.1em] text-milk hover:bg-burgundy-dark">
          Start a request
        </Link>
      </div>
    );
  }

  const setError = (key: string, on: boolean) => setErrors((e) => ({ ...e, [key]: on }));

  const finishEditing = () => {
    const missing = missingLines(request);
    if (missing.length > 0) {
      setErrors((e) => ({ ...e, ...Object.fromEntries(missing.map((k) => [k, true])) }));
      fields.current[missing[0]]?.focus();
      return;
    }
    const cleaned = cleanRequest(request);
    setRequest(cleaned);
    saveRequest(cleaned);
    setEditing(false);
  };

  const send = async () => {
    if (sending) return;
    if (editing) {
      finishEditing();
      return;
    }
    const problems = validateContact(contact);
    setContactErrors(problems);
    if (Object.keys(problems).length > 0) {
      focusFirstContactError(problems);
      return;
    }
    setSending(true);
    setSendError("");
    const payload = buildPayload(request, contact, note);
    const result = await sendRequest(payload);
    setSending(false);
    if (!result.ok) {
      setSendError(result.error);
      return;
    }
    clearRequest();
    setSent({ payload, reference: result.reference });
  };

  return (
    // Desktop: the receipt stays in view on the left while the details are
    // filled in on the right. Phones: one under the other.
    <div className="lg:grid lg:grid-cols-2 lg:items-start lg:gap-x-16">
      <div className="lg:col-span-2 lg:mb-8">
        <h1 className="font-heading text-2xl font-semibold uppercase text-brown lg:text-[32px] lg:leading-[38px]">Your request</h1>
        <p className="mt-1 font-body text-sm text-stone lg:mt-2 lg:text-base">Check it, add your details, then send it to us.</p>
      </div>

      {/* ── The receipt ── */}
      <section aria-labelledby={`${id}-receipt`} className="mt-5 drop-shadow-[0_6px_18px_rgba(77,24,8,0.10)] lg:sticky lg:top-28 lg:mt-0">
        <div className="bg-white px-5 pb-5 pt-6 lg:px-8 lg:pb-7 lg:pt-8">
          <div className="flex flex-col items-center text-center">
            <CoziLogo variant="mark" className="h-12 w-auto" />
            <h2 id={`${id}-receipt`} className="mt-3 font-body text-xs font-semibold uppercase tracking-[0.3em] text-brown">
              Custom order request
            </h2>
            <p className="mt-1 font-body text-xs text-stone">{today}</p>
          </div>

          <div aria-hidden="true" className="my-4 border-t-2 border-dashed border-line" />

          {editing ? (
            <div>
              {CUSTOM_REQUEST_LINES.map((line) => {
                const fid = `${id}-${line.key}`;
                return (
                  <div key={line.key}>
                    <label htmlFor={fid} className={LABEL}>
                      {line.receiptLabel}
                      {!line.required && <span className="font-normal text-stone"> (optional)</span>}
                    </label>
                    <input
                      ref={(el) => {
                        fields.current[line.key] = el;
                      }}
                      id={fid}
                      type="text"
                      value={request[line.key]}
                      maxLength={line.max}
                      placeholder={line.placeholder}
                      aria-invalid={errors[line.key] || undefined}
                      aria-describedby={errors[line.key] ? `${fid}-error` : undefined}
                      onChange={(e) => {
                        setRequest({ ...request, [line.key]: e.target.value });
                        if (e.target.value.trim()) setError(line.key, false);
                      }}
                      className={cn(INPUT, errors[line.key] ? INPUT_ERROR : INPUT_OK)}
                    />
                    {errors[line.key] && (
                      <p id={`${fid}-error`} className="mt-1 font-body text-[13px] text-error">{REQUEST_ERRORS[line.key]}</p>
                    )}
                  </div>
                );
              })}
              <div role="group" aria-labelledby={`${id}-gift`} className="mt-4 flex items-center gap-2.5">
                <span id={`${id}-gift`} className="flex-1 font-body text-[13px] font-medium text-brown">Is it a gift?</span>
                {[true, false].map((yes) => (
                  <button
                    key={String(yes)}
                    type="button"
                    aria-pressed={request.gift === yes}
                    onClick={() => setRequest({ ...request, gift: yes })}
                    className={cn(
                      "focus-ring h-11 min-w-[72px] rounded-[4px] border px-4 font-body text-sm font-semibold uppercase tracking-[0.08em]",
                      request.gift === yes ? "border-brown bg-brown text-milk" : "border-stone bg-white text-brown",
                    )}
                  >
                    {yes ? "Yes" : "No"}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={finishEditing}
                className="focus-ring mt-5 h-12 w-full rounded-[4px] border border-brown font-body text-[13px] font-semibold uppercase tracking-[0.1em] text-brown hover:bg-brown hover:text-milk"
              >
                Done
              </button>
            </div>
          ) : (
            <>
              <ul className="flex flex-col gap-3">
                {receiptRows(request).map((row) => (
                  <li key={row.label} className="flex items-start gap-3 font-body text-sm leading-5 text-brown">
                    <svg aria-hidden="true" viewBox="0 0 24 24" className="mt-0.5 h-4 w-4 shrink-0 text-burgundy" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
                      <path d="M5 12.5l4.5 4.5L19 7.5" />
                    </svg>
                    <span className="w-24 shrink-0 text-xs font-semibold uppercase leading-5 tracking-[0.08em]">{row.label}</span>
                    <span className="min-w-0 flex-1 break-words text-right">{row.value}</span>
                  </li>
                ))}
              </ul>
              <button
                type="button"
                onClick={() => setEditing(true)}
                className="focus-ring mt-4 min-h-11 font-body text-[13px] font-semibold text-burgundy underline underline-offset-4"
              >
                Edit request
              </button>
            </>
          )}

          <div aria-hidden="true" className="my-4 border-t-2 border-dashed border-line" />
          <div className="flex items-baseline justify-between gap-3 font-body text-brown">
            <span className="text-xs font-semibold uppercase tracking-[0.08em]">Price</span>
            <span className="text-right text-sm">We&apos;ll send it to you</span>
          </div>
          <p className="mt-4 text-center font-body text-[11px] uppercase tracking-[0.2em] text-stone">
            Handmade in Ireland · cozihandmade.com
          </p>
        </div>
        {/* Torn-paper bottom edge. */}
        <div
          aria-hidden="true"
          className="h-3 bg-[length:16px_12px] bg-repeat-x"
          style={{
            backgroundImage:
              "linear-gradient(135deg, #fff 33%, transparent 33%), linear-gradient(225deg, #fff 33%, transparent 33%)",
          }}
        />
      </section>

      {/* ── Your details ── */}
      <section aria-labelledby={`${id}-reply`} className="mt-8 lg:mt-0">
        <h2 id={`${id}-reply`} className="font-heading text-lg font-semibold uppercase text-brown">Your details</h2>
        <ContactFields
          value={contact}
          errors={contactErrors}
          onChange={(patch) => {
            setContact({ ...contact, ...patch });
            setContactErrors((e) => ({ ...e, ...Object.fromEntries(Object.keys(patch).map((k) => [k, undefined])) }));
          }}
        />

        <label htmlFor={`${id}-note`} className={LABEL}>
          Anything else? <span className="font-normal text-stone">(optional)</span>
        </label>
        <textarea
          id={`${id}-note`}
          value={note}
          maxLength={CUSTOM_REQUEST_NOTE_MAX}
          rows={3}
          placeholder="A name to add, who it's for, anything"
          onChange={(e) => setNote(e.target.value)}
          className={cn(INPUT, INPUT_OK, "h-24 resize-none py-3 leading-6 focus:py-[11px]")}
        />

        {/* The policy in short; the full text opens underneath. Agreeing (the
            tick box) happens on the payment page. */}
        <section aria-labelledby={`${id}-policy`} className="mt-6 rounded-[4px] border border-line bg-white px-4 pb-1 pt-4 font-body text-[13px] leading-5 text-brown">
          <h3 id={`${id}-policy`} className="text-sm font-semibold">Before you send</h3>
          <ul className="mt-2 flex list-disc flex-col gap-1.5 pl-4 marker:text-burgundy">
            {CUSTOM_ORDER_TERMS_SHORT.map((line) => <li key={line}>{line}</li>)}
          </ul>
          <details>
            <summary className="focus-ring mt-1 flex min-h-11 cursor-pointer items-center font-semibold text-burgundy underline underline-offset-4">
              Read the full policy
            </summary>
            <p className="whitespace-pre-line border-t border-line py-4 [overflow-wrap:anywhere]">{CUSTOM_ORDER_TERMS}</p>
          </details>
        </section>

        <span className="relative mr-3.5 mt-9 block">
          <button
            type="button"
            onClick={send}
            disabled={sending}
            aria-busy={sending}
            className="focus-ring flex h-14 w-full items-center rounded-[4px] bg-burgundy pl-5 pr-16 font-body text-[13px] font-semibold uppercase tracking-[0.1em] text-milk transition-colors duration-150 hover:bg-burgundy-dark"
          >
            {sending ? "Sending…" : "Send request"}
          </button>
          <span aria-hidden="true" className="pointer-events-none absolute -right-3.5 -top-3.5 grid h-12 w-12 place-items-center rounded-full border-[3px] border-cream bg-brown text-milk">
            <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
              <path d="M7 17L17 7M9 7h8v8" />
            </svg>
          </span>
        </span>
        <p role="alert" className="mt-3 text-center font-body text-[13px] leading-5 text-error empty:hidden">{sendError}</p>
        <p className="mt-3 text-center font-body text-[13px] leading-5 text-stone">
          Nothing to pay now. We&apos;ll send you a price and a secure payment link.
        </p>
      </section>
    </div>
  );
}
