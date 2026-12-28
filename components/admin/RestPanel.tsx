"use client";

// A custom order whose first half is paid: what's left, and "Ready: ask for the
// rest", which opens the same payment link again for that amount.

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { CustomOrderReply } from "@/lib/custom-order/admin";
import { customerWhatsAppUrl, eur, linkDate, payLinkWhatsAppMessage } from "@/lib/custom-order/messages";
import { LINK_DAYS, amountsFor, isLinkExpired, type CustomOrderRow } from "@/lib/custom-order/orders";

const MAIN = "flex min-h-14 w-full items-center justify-center rounded-lg bg-[#8B2035] px-4 text-base font-semibold text-white hover:opacity-90 disabled:opacity-50";
const SECOND = "flex min-h-12 w-full items-center justify-center rounded-lg border border-gray-400 bg-white px-4 text-sm font-medium text-gray-900 hover:bg-gray-50 disabled:opacity-50";

export default function RestPanel({ order: initial, payUrl: initialUrl, blocked }: {
  order: CustomOrderRow;
  payUrl: string | null;
  /** Why links can't be sent right now, or null. */
  blocked: string | null;
}) {
  const router = useRouter();
  const [order, setOrder] = useState(initial);
  const [url, setUrl] = useState(initialUrl);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const left = eur(amountsFor(order, "rest")?.totalEUR ?? 0);
  const expired = !!url && isLinkExpired(order);

  async function call(action: string, path: string, method: string, body: object, done: (r: CustomOrderReply) => string) {
    if (busy) return;
    setBusy(action);
    setError("");
    setNotice("");
    try {
      const res = await fetch(`/api/admin/custom-orders/${order.id}${path}`, {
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
      if (data.emailed === false) setError("The link is open, but the email didn't send. Send it on WhatsApp or try Email again.");
      else setNotice(done(data));
      router.refresh();
    } catch {
      setError("No connection. Please try again.");
    } finally {
      setBusy(null);
    }
  }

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
      <section aria-label="Payments" className="rounded-xl border border-gray-200 bg-white p-4 text-sm text-gray-900">
        <p>{order.description} · {order.making_time}</p>
        <dl className="mt-3 space-y-1.5 border-t border-gray-100 pt-3">
          <div className="flex justify-between gap-3">
            <dt>First half paid{order.deposit_paid_at && `, ${linkDate(order.deposit_paid_at)}`}</dt>
            <dd className="tabular-nums">{eur(Number(order.deposit_amount))}</dd>
          </div>
          <div className="flex justify-between gap-3 text-base font-semibold">
            <dt>Left to pay{Number(order.delivery_price) > 0 && ", with delivery"}</dt>
            <dd data-testid="left-to-pay" className="tabular-nums">{left}</dd>
          </div>
        </dl>
      </section>

      <div role="status" className="empty:hidden mt-4 rounded-lg bg-green-50 px-4 py-3 text-sm text-green-900">{notice}</div>
      <p role="alert" className="empty:hidden mt-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>
      {blocked && <p className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">{blocked}</p>}

      {!url ? (
        <>
          <button
            type="button"
            disabled={!!busy || !!blocked}
            onClick={() => call("rest", "", "PATCH", { action: "rest", sendEmail: !!order.customer_email }, (r) => (r.emailed ? "Emailed. The link now asks for the rest." : "The link now asks for the rest. Send it on WhatsApp."))}
            className={`${MAIN} mt-4`}
          >
            {busy === "rest" ? "Opening the link…" : `Ready: ask for the rest (${left})`}
          </button>
          <p className="mt-2 text-sm text-gray-600">
            Tap this when the piece is finished.{" "}
            {order.customer_email ? "It emails the customer, and you can also send the link on WhatsApp." : "Then send the link on WhatsApp."}
          </p>
        </>
      ) : (
        <section aria-label="Payment link" className="mt-4 rounded-xl border border-gray-200 bg-white p-4">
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
                  <button type="button" disabled={!!busy} onClick={() => call("email", "/email", "POST", {}, () => "Emailed.")} className={SECOND}>
                    {busy === "email" ? "Sending…" : "Email again"}
                  </button>
                )}
              </>
            )}
            <button type="button" disabled={!!busy} onClick={() => call("extend", "", "PATCH", { action: "extend" }, () => `The link now works for ${LINK_DAYS} more days.`)} className={expired ? MAIN : SECOND}>
              {busy === "extend" ? "Saving…" : `Extend for ${LINK_DAYS} days from today`}
            </button>
          </div>
        </section>
      )}
      <p className="mt-4 text-sm text-gray-600">Don&apos;t send the piece until this order shows as Paid. The price is locked now that half is paid.</p>
    </div>
  );
}
