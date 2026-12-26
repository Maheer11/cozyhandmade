"use client";

// The list on /admin/subscribers. The filters work on what the page already
// loaded (the newest of each status), so using them never reloads the page and
// the "New" labels stay for the whole visit.

import { useEffect, useState } from "react";
import type { SubscriberStatus, SubscriberView } from "@/lib/subscribers/types";
import { useNewSubscribers } from "./NewSubscribers";

type Filter = "all" | SubscriberStatus;

const FILTERS: { key: Filter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "confirmed", label: "Confirmed" },
  { key: "pending", label: "Pending" },
  { key: "unsubscribed", label: "Unsubscribed" },
];

const STATUS_STYLE: Record<SubscriberView["statusLabel"], string> = {
  Confirmed: "bg-green-100 text-green-800",
  Pending: "bg-amber-100 text-amber-800",
  "Link expired": "bg-gray-100 text-gray-700",
  Unsubscribed: "bg-red-100 text-red-700",
};

export default function SubscriberList({
  people,
  totals,
  limit,
  seenAt,
}: {
  people: SubscriberView[];
  /** Everyone, not only the people listed. null: couldn't be counted. */
  totals: Record<SubscriberStatus, number | null>;
  limit: number;
  /** When the server read the list. */
  seenAt: number;
}) {
  const [filter, setFilter] = useState<Filter>("all");
  // Kept from when the page was opened, whatever re-renders it later.
  const [newIds] = useState(() => new Set(people.filter((p) => p.isNew).map((p) => p.id)));

  const { markSeen } = useNewSubscribers();
  useEffect(() => markSeen(seenAt), [markSeen, seenAt]);

  const shown = people.filter((p) => filter === "all" || p.status === filter).slice(0, limit);
  const counts = filter === "all" ? Object.values(totals) : [totals[filter]];
  const total = counts.some((n) => n === null) ? null : counts.reduce<number>((sum, n) => sum + (n ?? 0), 0);

  if (people.length === 0) {
    return <p className="rounded-xl border border-gray-200 bg-white p-6 text-sm text-gray-600 shadow-sm">Nobody has subscribed yet.</p>;
  }

  return (
    <>
      <div role="group" aria-label="Show" className="mb-4 flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            type="button"
            aria-pressed={filter === f.key}
            onClick={() => setFilter(f.key)}
            className={`focus-ring min-h-11 rounded-full border px-4 text-sm font-medium ${
              filter === f.key ? "border-brown bg-brown text-white" : "border-gray-300 bg-white text-gray-700 hover:bg-gray-50"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {shown.length === limit && (total === null || total > limit) && (
        <p className="mb-3 text-sm text-gray-600">
          Showing the newest {limit}
          {total !== null && ` of ${total.toLocaleString("en-GB")}`}
        </p>
      )}

      {shown.length === 0 ? (
        <p className="rounded-xl border border-gray-200 bg-white p-6 text-sm text-gray-600 shadow-sm">No {filter} subscribers.</p>
      ) : (
        <ul aria-label="Subscribers" className="space-y-3 lg:space-y-0 lg:divide-y lg:divide-gray-100 lg:rounded-xl lg:border lg:border-gray-200 lg:bg-white lg:shadow-sm">
          {shown.map((p) => (
            <li key={p.id} className="rounded-xl border border-gray-200 bg-white p-4 text-sm shadow-sm lg:rounded-none lg:border-0 lg:bg-transparent lg:px-5 lg:shadow-none">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
                <span className="min-w-0 font-medium text-gray-900 [overflow-wrap:anywhere]">{p.email}</span>
                {newIds.has(p.id) && <span className="rounded-full bg-burgundy px-2 py-0.5 text-xs font-semibold text-white">New</span>}
                <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLE[p.statusLabel]}`}>{p.statusLabel}</span>
              </div>
              <dl className="mt-2.5 grid gap-x-6 gap-y-1.5 lg:grid-cols-4">
                {[
                  ["Location", p.location ?? "Not recorded"],
                  ["Device", p.device ?? "Not recorded"],
                  ["Subscribed", p.subscribed],
                  ["Form", p.form],
                ].map(([label, value]) => (
                  <div key={label} className="flex gap-2 lg:block">
                    <dt className="w-24 shrink-0 text-gray-500 lg:w-auto lg:text-xs">{label}</dt>
                    <dd className="min-w-0 text-gray-800">{value}</dd>
                  </div>
                ))}
              </dl>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
