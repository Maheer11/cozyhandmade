import type { Metadata } from "next";
import type { SupabaseClient } from "@supabase/supabase-js";
import { customOrderTermsMissing } from "@/config/custom-order-terms";
import PayFlow, { type PayView } from "@/components/custom-order/PayFlow";
import PayMessage from "@/components/custom-order/PayMessage";
import { countryLabel } from "@/lib/custom-order/country";
import { eur, linkDate } from "@/lib/custom-order/messages";
import { amountsFor, customOrderAmounts, customOrderRef } from "@/lib/custom-order/orders";
import { findByToken, payState } from "@/lib/custom-order/payments";
import { createAdminClient } from "@/lib/supabase/admin";

// A custom order's private payment link. No account needed. Anyone holding the
// link can open it, so nothing the customer typed about themselves is ever sent
// to this page: only what was agreed. noindex, no-referrer and no-store are set
// in next.config.ts.

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Your custom order | Cozi Handmade",
  robots: { index: false, follow: false },
};

export default async function PayPage({ params }: PageProps<"/pay/[token]">) {
  const { token } = await params;
  const row = await findByToken(createAdminClient() as unknown as SupabaseClient, token);
  const state = payState(row);
  const reference = row ? customOrderRef(row.id) : "";
  const amounts = row ? customOrderAmounts(row) : null;

  if (!row || !amounts || state === "not_found") {
    return <PayMessage title="We can't find this order" body="Check that you opened the whole link. If it still doesn't work, message us and we'll send it again." />;
  }
  if (state === "paid") {
    return <PayMessage title="This order is paid" body="Thank you. We have your payment, and your confirmation email has the details." reference={reference} />;
  }
  if (state === "half_paid") {
    return (
      <PayMessage
        title="Your first half is paid"
        body={`Thank you. We have your ${eur(Number(row.deposit_amount))}, and there is ${eur(amountsFor(row, "rest")?.totalEUR ?? 0)} left to pay. We'll message you when your piece is ready, and you can pay it on this same link.`}
        reference={reference}
      />
    );
  }
  if (state === "cancelled") {
    return <PayMessage title="This order was cancelled" body="Nothing can be paid here. If you'd still like your piece, message us." reference={reference} />;
  }
  if (state === "expired") {
    return <PayMessage title="This payment link has expired" body="Message us and we'll open it again for you." reference={reference} />;
  }
  if (customOrderTermsMissing()) {
    return <PayMessage title="Payment isn't open yet" body="Message us and we'll let you know as soon as you can pay." reference={reference} />;
  }

  const rest = row.status === "half_paid" ? amountsFor(row, "rest") : null;
  const half = rest ? null : amountsFor(row, "half");
  const due = rest ?? amounts;
  const view: PayView = {
    token,
    reference,
    description: row.description ?? "",
    makingTime: row.making_time ?? "",
    pickup: row.delivery_method === "pickup",
    country: row.delivery_country ?? "",
    countryName: countryLabel(row.delivery_country),
    itemEUR: amounts.subtotalEUR,
    deliveryEUR: amounts.shippingEUR,
    totalEUR: amounts.totalEUR,
    dueEUR: due.totalEUR,
    dueCents: due.totalCents,
    paidEUR: rest ? Number(row.deposit_amount) : 0,
    half: half && { nowEUR: half.totalEUR, nowCents: half.totalCents, laterEUR: (amounts.totalCents - half.totalCents) / 100 },
    priceVersion: row.price_version,
    payBy: linkDate(row.link_expires_at),
  };
  return <PayFlow view={view} />;
}
