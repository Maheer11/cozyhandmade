import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import CustomOrderForm from "@/components/admin/CustomOrderForm";
import RestPanel from "@/components/admin/RestPanel";
import { TERMS_MISSING_MESSAGE, customOrderTermsMissing } from "@/config/custom-order-terms";
import { loadCustomOrder } from "@/lib/custom-order/admin";
import { STATUS_STYLE, statusLabel, timeAgo } from "@/lib/custom-order/admin-labels";
import { countryLabel } from "@/lib/custom-order/country";
import { payUrl } from "@/lib/custom-order/link-email";
import { eur } from "@/lib/custom-order/messages";
import { customOrderRef, hasOpenLink, type CustomOrderRow } from "@/lib/custom-order/orders";
import { siteUrlFrom } from "@/lib/subscribe/service";
import { createAdminClient } from "@/lib/supabase/admin";

/** What she charged last time for the same piece and size. */
async function lastPrice(db: SupabaseClient, row: CustomOrderRow): Promise<number | null> {
  let query = db.from("custom_orders").select("item_price").neq("id", row.id).not("item_price", "is", null);
  query = row.piece_slug ? query.eq("piece_slug", row.piece_slug) : query.eq("piece_name", row.piece_name);
  query = row.size ? query.eq("size", row.size) : query.is("size", null);
  // "Something else" covers every idea, so its last price says nothing.
  if (!row.piece_slug && row.piece_name === "Something else") return null;
  const { data } = await query.order("updated_at", { ascending: false }).limit(1);
  const price = (data as { item_price: number }[] | null)?.[0]?.item_price;
  return price == null ? null : Number(price);
}

export default async function AdminCustomOrderPage({ params, searchParams }: PageProps<"/admin/custom-orders/[id]">) {
  const db = createAdminClient() as unknown as SupabaseClient;
  const order = await loadCustomOrder(db, (await params).id);
  if (!order) notFound();

  const { created } = await searchParams;
  const h = await headers();
  const host = h.get("host") ?? "localhost:3000";
  const site = siteUrlFrom(new Request(`${h.get("x-forwarded-proto") ?? "http"}://${host}`));
  const last = order.item_price == null ? await lastPrice(db, order) : null;

  const rows = [
    ["Piece", order.piece_name],
    ["Size", order.size],
    ["Colours", order.colours],
    ["Needed", order.needed_by],
    ["For", order.for_whom],
    ["Notes", order.notes],
    ["Deliver to", countryLabel(order.delivery_country)],
  ].filter(([, v]) => v);

  return (
    <div className="max-w-xl p-4 lg:p-8">
      <Link href="/admin/custom-orders" className="inline-flex min-h-11 items-center text-sm text-gray-600">← Custom orders</Link>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="break-words text-2xl font-semibold text-gray-900">{order.customer_name}</h1>
          <p className="text-sm text-gray-500">{customOrderRef(order.id)} · {timeAgo(order.created_at)}</p>
        </div>
        <span className={`mt-1 shrink-0 rounded-full px-3 py-1 text-xs font-medium ${STATUS_STYLE[order.status]}`}>{statusLabel(order)}</span>
      </div>

      <section aria-label="Their request" className="mb-5 rounded-xl border border-gray-200 bg-white p-4 text-sm">
        <dl className="space-y-1.5">
          {rows.map(([label, value]) => (
            <div key={label} className="flex gap-3">
              <dt className="w-20 shrink-0 text-gray-500">{label}</dt>
              <dd className="min-w-0 whitespace-pre-line break-words text-gray-900">{value}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 break-words border-t border-gray-100 pt-3 text-gray-600">
          {[order.customer_email, order.customer_whatsapp].filter(Boolean).join(" · ") || "No email or WhatsApp number"}
        </p>
      </section>

      {order.status === "half_paid" ? (
        <RestPanel
          order={order}
          payUrl={order.pay_token && hasOpenLink(order) ? payUrl(site, order.pay_token) : null}
          blocked={customOrderTermsMissing() ? TERMS_MISSING_MESSAGE : null}
        />
      ) : order.status === "paid" ? (
        <section className="rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-900">
          <p className="text-base font-semibold">Paid {eur(Number(order.item_price) + Number(order.delivery_price))}</p>
          {order.deposit_amount != null && <p className="mt-1">Paid in two parts, both received.</p>}
          <p className="mt-1">{order.description} · {order.making_time}</p>
          <Link href="/admin/orders" className="mt-2 inline-flex min-h-11 items-center font-medium underline underline-offset-2">
            Open Orders to mark it shipped
          </Link>
        </section>
      ) : (
        <CustomOrderForm
          order={order}
          payUrl={order.pay_token && order.status === "link_sent" ? payUrl(site, order.pay_token) : null}
          lastPrice={last}
          created={typeof created === "string" ? created : undefined}
          blocked={customOrderTermsMissing() ? TERMS_MISSING_MESSAGE : null}
        />
      )}
    </div>
  );
}
