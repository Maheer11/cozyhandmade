import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import { STATUS_STYLE, statusLabel, timeAgo } from "@/lib/custom-order/admin-labels";
import { amountsFor, type CustomOrderRow } from "@/lib/custom-order/orders";
import { eur } from "@/lib/custom-order/messages";
import { createAdminClient } from "@/lib/supabase/admin";

// Custom orders: requests waiting for a price, links sent, and paid ones.
// Waiting come first, the oldest at the top, so nobody is left waiting.

const FILTERS = [
  { key: "waiting", label: "Waiting", status: "requested" },
  { key: "sent", label: "Link sent", status: "link_sent" },
  { key: "half", label: "Half paid", status: "half_paid" },
  { key: "paid", label: "Paid", status: "paid" },
  { key: "all", label: "All", status: null },
] as const;

const LIMIT = 200;

export default async function AdminCustomOrdersPage({ searchParams }: PageProps<"/admin/custom-orders">) {
  const show = (await searchParams).show;
  const filter = FILTERS.find((f) => f.key === show) ?? FILTERS[3];
  const db = createAdminClient() as unknown as SupabaseClient;

  // Waiting separately, so a long history can never push a request off the list.
  const [waiting, rest] = await Promise.all([
    filter.status === null || filter.status === "requested"
      ? db.from("custom_orders").select("*").eq("status", "requested").order("created_at", { ascending: true }).limit(LIMIT)
      : null,
    filter.status === "requested"
      ? null
      : filter.status
        ? db.from("custom_orders").select("*").eq("status", filter.status).order("updated_at", { ascending: false }).limit(LIMIT)
        : db.from("custom_orders").select("*").neq("status", "requested").order("updated_at", { ascending: false }).limit(LIMIT),
  ]);
  const error = waiting?.error ?? rest?.error;
  const orders = [...(waiting?.data ?? []), ...(rest?.data ?? [])] as CustomOrderRow[];

  return (
    <div className="max-w-3xl p-4 lg:p-8">
      <div className="mb-5 flex items-center justify-between gap-3">
        <h1 className="text-xl font-semibold text-gray-900 lg:text-2xl">Custom orders</h1>
        <Link href="/admin/custom-orders/new" className="inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-lg bg-[#8B2035] px-4 text-sm font-medium text-white hover:opacity-90">
          New payment link
        </Link>
      </div>

      {error ? (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          Custom orders can&apos;t be read. If this is a new setup, run migration{" "}
          <span className="font-mono">024_custom_orders.sql</span> in the Supabase SQL editor. Until then, requests still arrive by email.
        </p>
      ) : (
        <>
          <nav aria-label="Filter custom orders" className="mb-4 flex gap-2 overflow-x-auto">
            {FILTERS.map((f) => (
              <Link
                key={f.key}
                href={f.key === "all" ? "/admin/custom-orders" : `/admin/custom-orders?show=${f.key}`}
                aria-current={f.key === filter.key ? "page" : undefined}
                className={`inline-flex min-h-11 shrink-0 items-center rounded-full border px-4 text-sm ${
                  f.key === filter.key ? "border-[#4D1808] bg-[#4D1808] text-white" : "border-gray-300 bg-white text-gray-700"
                }`}
              >
                {f.label}
              </Link>
            ))}
          </nav>
          <ul className="divide-y divide-gray-100 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
            {orders.map((o) => (
              <li key={o.id}>
                <Link href={`/admin/custom-orders/${o.id}`} className="flex items-center gap-3 px-4 py-3.5 hover:bg-gray-50">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium text-gray-900">{o.customer_name}</span>
                    <span className="block truncate text-sm text-gray-600">{o.description ?? o.piece_name}</span>
                    <span className="block text-xs text-gray-500">{timeAgo(o.created_at)}</span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className={`inline-block rounded-full px-2.5 py-1 text-xs font-medium ${STATUS_STYLE[o.status]}`}>{statusLabel(o)}</span>
                    {o.item_price != null && o.delivery_price != null && (
                      <span className="mt-1 block text-sm tabular-nums text-gray-700">{o.status === "half_paid" ? `${eur(amountsFor(o, "rest")?.totalEUR ?? 0)} left` : eur(Number(o.item_price) + Number(o.delivery_price))}</span>
                    )}
                  </span>
                </Link>
              </li>
            ))}
            {orders.length === 0 && (
              <li className="px-4 py-12 text-center text-sm text-gray-500">
                {filter.key === "waiting" ? "Nothing is waiting for a price." : "Nothing here yet."}
              </li>
            )}
          </ul>
        </>
      )}
    </div>
  );
}
