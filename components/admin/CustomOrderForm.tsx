"use client";

// One custom order on one screen, made for a phone: check the description, type
// a price, tap once. Afterwards the link can be sent on WhatsApp, copied or
// emailed again, and changed until it's paid.

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { COUNTRY_OPTIONS } from "@/lib/checkout/address";
import { calculateShipping } from "@/lib/checkout/shipping";
import { normaliseCountry, splitCountry } from "@/lib/custom-order/country";
import type { CustomOrderReply } from "@/lib/custom-order/admin";
import { customerWhatsAppUrl, eur, linkDate, payLinkWhatsAppMessage } from "@/lib/custom-order/messages";
import {
  LINK_DAYS,
  MAKING_TIMES,
  PARCEL_WEIGHTS,
  defaultDescription,
  isLinkExpired,
  parseEuro,
  splitAmounts,
  type CustomDelivery,
  type CustomOrderRow,
} from "@/lib/custom-order/orders";

const INPUT =
  "block w-full min-h-12 rounded-lg border border-gray-400 bg-white px-3 py-2.5 text-base text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#8B2035]";
const LABEL = "mb-1.5 mt-4 block text-sm font-medium text-gray-800";
const MAIN = "flex min-h-14 w-full items-center justify-center rounded-lg bg-[#8B2035] px-4 text-base font-semibold text-white hover:opacity-90 disabled:opacity-50";
const SECOND = "flex min-h-12 w-full items-center justify-center rounded-lg border border-gray-400 bg-white px-4 text-sm font-medium text-gray-900 hover:bg-gray-50 disabled:opacity-50";
const chip = (on: boolean) =>
  `min-h-11 rounded-full border px-4 text-sm ${on ? "border-[#4D1808] bg-[#4D1808] text-white" : "border-gray-400 bg-white text-gray-800"}`;

const EMAIL_FAILED = "The link is saved, but the email didn't send. Send it on WhatsApp or try Email again.";

const price = (n: number | null | undefined) => (n == null ? "" : String(Number(n)));

export default function CustomOrderForm({ order: initial, payUrl: initialUrl, lastPrice, blocked, created }: {
  order: CustomOrderRow | null;
  payUrl: string | null;
  lastPrice: number | null;
  /** Why links can't be created right now, or null. */
  blocked: string | null;
  /** Set just after "New payment link" made this order. */
  created?: string;
}) {
  const id = useId();
  const router = useRouter();
  const [order, setOrder] = useState(initial);
  const [url, setUrl] = useState(initialUrl);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState(created === "not-emailed" ? EMAIL_FAILED : "");
  const [notice, setNotice] = useState(created === "emailed" ? "Link created and emailed." : created === "yes" ? "Link created." : "");
  const [confirmCancel, setConfirmCancel] = useState(false);

  const start = splitCountry(initial?.delivery_country);
  const [f, setF] = useState({
    name: initial?.customer_name ?? "",
    email: initial?.customer_email ?? "",
    whatsapp: initial?.customer_whatsapp ?? "",
    description: initial ? initial.description ?? defaultDescription(initial) : "",
    country: start.country,
    otherCountry: start.otherCountry,
    deliveryMethod: (initial?.delivery_method ?? "post") as CustomDelivery,
    itemPrice: price(initial?.item_price ?? lastPrice),
    deliveryPrice: price(initial?.delivery_price),
    makingTime: initial?.making_time ?? "",
    // On for a new price (owner, 2026-12-28); after that, whatever was saved.
    allowSplit: initial?.pay_token ? initial.allow_split : true,
  });
  const [grams, setGrams] = useState<number | null>(null);
  const [ownTime, setOwnTime] = useState(!!initial?.making_time && !(MAKING_TIMES as readonly string[]).includes(initial.making_time));
  const set = (patch: Partial<typeof f>) => setF((old) => ({ ...old, ...patch }));

  const postage = (country: string, otherCountry: string, weight: number) =>
    price(calculateShipping([{ quantity: 1, shippingWeightGrams: weight }], normaliseCountry(country === "Other" ? otherCountry : country)).priceEUR);
  /** A new country changes the price of the weight already chosen. */
  const setCountry = (country: string, otherCountry: string) =>
    set({ country, otherCountry, ...(grams ? { deliveryPrice: postage(country, otherCountry, grams) } : {}) });

  const pickup = f.deliveryMethod === "pickup";
  const item = parseEuro(f.itemPrice);
  const delivery = pickup ? 0 : parseEuro(f.deliveryPrice);
  const total = item != null && delivery != null ? item + delivery : null;
  const split = item != null && item >= 1 && delivery != null ? splitAmounts(item, delivery) : null;
  const live = order?.status === "link_sent" && url;
  const expired = order ? order.status === "link_sent" && isLinkExpired(order) : false;
  const willEmail = !live && !!f.email.trim();

  async function call(action: string, path: string, method: string, body: object, done: (r: CustomOrderReply) => string) {
    if (busy) return;
    setBusy(action);
    setError("");
    setNotice("");
    try {
      const res = await fetch(`/api/admin/custom-orders${path}`, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = (await res.json().catch(() => null)) as (CustomOrderReply & { error?: string }) | null;
      if (!res.ok || !data?.order) {
        setError(data?.error ?? "Something went wrong. Please try again.");
        return;
      }
      setOrder(data.order);
      setUrl(data.payUrl);
      if (data.emailed === false) setError(EMAIL_FAILED);
      else setNotice(done(data));
      setConfirmCancel(false);
      // Keeps the badge and the status at the top in step.
      if (order) router.refresh();
      else router.replace(`/admin/custom-orders/${data.order.id}?created=${data.emailed === undefined ? "yes" : data.emailed ? "emailed" : "not-emailed"}`);
    } catch {
      setError("No connection. Please try again.");
    } finally {
      setBusy(null);
    }
  }

  const save = () =>
    call(
      "save",
      order ? `/${order.id}` : "",
      order ? "PATCH" : "POST",
      { ...f, action: "quote", country: f.country === "Other" ? f.otherCountry : f.country, sendEmail: willEmail },
      (r) => (r.emailed ? "Link created and emailed." : live ? "Changes saved. The same link shows them." : "Link created."),
    );

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url ?? "");
      setNotice("Link copied.");
    } catch {
      setError("Couldn't copy. Press and hold the link above to copy it.");
    }
  };

  return (
    <div className="pb-10">
      {live && order && (
        <section aria-label="Payment link" className="mb-6 rounded-xl border border-gray-200 bg-white p-4">
          <p className="break-all text-sm text-gray-700">{url}</p>
          <p className={`mt-1 text-sm ${expired ? "font-medium text-red-700" : "text-gray-500"}`}>
            {expired ? "This link has expired." : `Works until ${linkDate(order.link_expires_at)}.`}
            {order.link_emailed_at && ` Emailed ${linkDate(order.link_emailed_at)}.`}
          </p>
          <div className="mt-4 grid gap-2.5">
            {!expired && (
              <>
                <a href={customerWhatsAppUrl(order.customer_whatsapp, payLinkWhatsAppMessage(order, url))} target="_blank" rel="noopener noreferrer" className={MAIN}>
                  Send on WhatsApp
                </a>
                <button type="button" onClick={copy} className={SECOND}>Copy link</button>
                {order.customer_email && (
                  <button type="button" disabled={!!busy} onClick={() => call("email", `/${order.id}/email`, "POST", {}, () => "Emailed.")} className={SECOND}>
                    {busy === "email" ? "Sending…" : "Email again"}
                  </button>
                )}
              </>
            )}
            <button type="button" disabled={!!busy} onClick={() => call("extend", `/${order.id}`, "PATCH", { action: "extend" }, () => `The link now works for ${LINK_DAYS} more days.`)} className={expired ? MAIN : SECOND}>
              {busy === "extend" ? "Saving…" : `Extend for ${LINK_DAYS} days from today`}
            </button>
          </div>
        </section>
      )}

      <div role="status" className="empty:hidden mb-4 rounded-lg bg-green-50 px-4 py-3 text-sm text-green-900">{notice}</div>
      {blocked && <p className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">{blocked}</p>}

      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        {live && <h2 className="text-lg font-semibold text-gray-900">Change what was agreed</h2>}

        <details open={!initial} className="mt-2">
          <summary className="min-h-11 cursor-pointer py-2.5 text-sm font-medium text-gray-800">Customer details</summary>
          <label htmlFor={`${id}-name`} className={LABEL}>Name</label>
          <input id={`${id}-name`} className={INPUT} maxLength={100} value={f.name} onChange={(e) => set({ name: e.target.value })} />
          <label htmlFor={`${id}-email`} className={LABEL}>Email (optional)</label>
          <input id={`${id}-email`} type="email" inputMode="email" className={INPUT} maxLength={200} value={f.email} onChange={(e) => set({ email: e.target.value })} />
          <label htmlFor={`${id}-wa`} className={LABEL}>WhatsApp number (optional)</label>
          <input id={`${id}-wa`} type="tel" inputMode="tel" className={INPUT} maxLength={40} placeholder="+353 87 000 0000" value={f.whatsapp} onChange={(e) => set({ whatsapp: e.target.value })} />
        </details>

        <label htmlFor={`${id}-desc`} className={LABEL}>What you&apos;re making</label>
        <textarea id={`${id}-desc`} rows={2} maxLength={500} className={INPUT} placeholder="Chunky throw, Medium, wine red" value={f.description} onChange={(e) => set({ description: e.target.value })} />

        <label htmlFor={`${id}-price`} className={LABEL}>
          Price (€){initial?.item_price == null && lastPrice != null && <span className="font-normal text-gray-600"> · Last time: {eur(lastPrice)}</span>}
        </label>
        <input id={`${id}-price`} inputMode="decimal" className={INPUT} placeholder="85" value={f.itemPrice} onChange={(e) => set({ itemPrice: e.target.value })} />

        <p id={`${id}-method`} className={LABEL}>Delivery</p>
        <div role="group" aria-labelledby={`${id}-method`} className="flex flex-wrap gap-2">
          <button type="button" aria-pressed={!pickup} className={chip(!pickup)} onClick={() => set({ deliveryMethod: "post" })}>Post</button>
          <button type="button" aria-pressed={pickup} className={chip(pickup)} onClick={() => set({ deliveryMethod: "pickup" })}>Pickup in Dublin (free)</button>
        </div>

        {!pickup && (
          <>
            <label htmlFor={`${id}-country`} className={LABEL}>Country</label>
            <select id={`${id}-country`} className={INPUT} value={f.country} onChange={(e) => setCountry(e.target.value, f.otherCountry)}>
              {COUNTRY_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
            {f.country === "Other" && (
              <>
                <label htmlFor={`${id}-other`} className={LABEL}>Which country?</label>
                <input id={`${id}-other`} className={INPUT} maxLength={60} value={f.otherCountry} onChange={(e) => setCountry("Other", e.target.value)} />
              </>
            )}

            <p id={`${id}-weight`} className={LABEL}>Parcel weight, up to</p>
            <div role="group" aria-labelledby={`${id}-weight`} className="flex flex-wrap gap-2">
              {PARCEL_WEIGHTS.map((w) => (
                <button
                  key={w.grams}
                  type="button"
                  aria-pressed={grams === w.grams}
                  className={chip(grams === w.grams)}
                  onClick={() => {
                    setGrams(w.grams);
                    set({ deliveryPrice: postage(f.country, f.otherCountry, w.grams) });
                  }}
                >
                  {w.label}
                </button>
              ))}
            </div>
            <label htmlFor={`${id}-delivery`} className={LABEL}>Delivery price (€)</label>
            <input
              id={`${id}-delivery`}
              inputMode="decimal"
              className={INPUT}
              placeholder="Choose a weight or type it"
              value={f.deliveryPrice}
              onChange={(e) => {
                setGrams(null);
                set({ deliveryPrice: e.target.value });
              }}
            />
          </>
        )}

        <p id={`${id}-time`} className={LABEL}>Making time</p>
        <div role="group" aria-labelledby={`${id}-time`} className="flex flex-wrap gap-2">
          {MAKING_TIMES.map((t) => (
            <button key={t} type="button" aria-pressed={!ownTime && f.makingTime === t} className={chip(!ownTime && f.makingTime === t)} onClick={() => { setOwnTime(false); set({ makingTime: t }); }}>
              {t}
            </button>
          ))}
          <button type="button" aria-pressed={ownTime} className={chip(ownTime)} onClick={() => { setOwnTime(true); set({ makingTime: "" }); }}>Other</button>
        </div>
        {ownTime && (
          <input aria-label="Making time in your own words" className={`${INPUT} mt-2`} maxLength={100} placeholder="Ready by 14 March" value={f.makingTime} onChange={(e) => set({ makingTime: e.target.value })} />
        )}

        <div className="mt-6 flex items-baseline justify-between text-gray-900">
          <span className="text-sm font-medium">Total</span>
          <span data-testid="order-total" className="text-2xl font-semibold tabular-nums">{total == null ? "–" : eur(total)}</span>
        </div>
        <label htmlFor={`${id}-split`} className="mt-4 flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border border-gray-400 bg-white px-3 py-3">
          <input id={`${id}-split`} type="checkbox" checked={f.allowSplit} onChange={(e) => set({ allowSplit: e.target.checked })} className="h-6 w-6 shrink-0 accent-[#8B2035]" />
          <span className="text-sm font-medium text-gray-900">Let the customer pay in two parts</span>
        </label>
        <p data-testid="split-preview" className="mt-2 text-sm text-gray-600">
          {!f.allowSplit
            ? "The customer pays the full amount now."
            : split
              ? `They choose: ${eur(split.half.totalEUR + split.rest.totalEUR)} now, or ${eur(split.half.totalEUR)} now and ${eur(split.rest.totalEUR)} when it's ready${split.rest.shippingEUR > 0 ? ", with delivery" : ""}.`
              : "They choose: pay in full, or half now and the rest when it's ready."}
        </p>
        <p role="alert" className="empty:hidden mt-3 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>
        <button type="submit" disabled={!!busy || !!blocked} className={`${live ? SECOND : MAIN} mt-3`}>
          {busy === "save" ? "Saving…" : live ? "Save changes" : willEmail ? "Create and email link" : "Create link"}
        </button>
      </form>

      {order && order.status !== "cancelled" && (
        <div className="mt-8 border-t border-gray-200 pt-4">
          {confirmCancel ? (
            <div className="rounded-lg border border-red-200 bg-white p-4">
              <p className="text-sm text-gray-900">Cancel this order? {live ? "The payment link will stop working." : "It will leave your waiting list."}</p>
              <div className="mt-3 flex gap-2">
                <button type="button" disabled={!!busy} onClick={() => call("cancel", `/${order.id}`, "PATCH", { action: "cancel" }, () => "Order cancelled.")} className="min-h-11 flex-1 rounded-lg bg-red-700 px-4 text-sm font-medium text-white disabled:opacity-50">
                  {busy === "cancel" ? "Cancelling…" : "Yes, cancel it"}
                </button>
                <button type="button" onClick={() => setConfirmCancel(false)} className="min-h-11 flex-1 rounded-lg border border-gray-400 px-4 text-sm">Keep it</button>
              </div>
            </div>
          ) : (
            <button type="button" onClick={() => setConfirmCancel(true)} className="min-h-11 text-sm font-medium text-red-700 underline underline-offset-2">Cancel this order</button>
          )}
        </div>
      )}
    </div>
  );
}
