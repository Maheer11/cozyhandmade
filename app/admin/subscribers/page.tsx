import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import SubscriberList from "@/components/admin/SubscriberList";
import { LIST_LIMIT, readSubscribersPage, type SubscribersPage } from "@/lib/subscribers/read";
import { newSince, SEEN_COOKIE } from "@/lib/subscribers/seen";
import { adminEmail } from "@/lib/updates/auth";

// Everyone who gave their email for Cozi updates (public.subscribers). Nothing
// to do with customer accounts. This page only reads.
export const dynamic = "force-dynamic";

function sourcesLine({ intro, newsletter, import: imported }: SubscribersPage["sources"]): string {
  const n = (value: number | null) => (value === null ? "couldn't be read" : value.toLocaleString("en-GB"));
  const parts = [`Private access screen: ${n(intro)}`, `Newsletter form: ${n(newsletter)}`];
  if (imported !== 0) parts.push(`Imported: ${n(imported)}`);
  return parts.join(" · ");
}

export default async function AdminSubscribersPage() {
  // Email addresses: checked here as well as in the layout.
  if (!(await adminEmail())) redirect("/");

  const now = new Date();
  const since = newSince((await cookies()).get(SEEN_COOKIE)?.value, now.getTime());
  let page: SubscribersPage | null = null;
  try {
    page = await readSubscribersPage(since, now);
  } catch {
    // Database not configured: the message below.
  }

  const cards = [
    { label: "Confirmed", value: page?.totals.confirmed, sub: "get updates", color: "#8B2035" },
    { label: "Pending", value: page?.totals.pending, sub: "haven't clicked the link", color: "#D97706" },
    { label: "Unsubscribed", value: page?.totals.unsubscribed, sub: "no longer get updates", color: "#6B7280" },
    { label: "Joined", value: page?.totals.joinedLast7Days, sub: "in the last 7 days", color: "#059669" },
  ];

  return (
    <div className="p-4 sm:p-8">
      <div className="mb-7">
        <h1 className="text-2xl font-semibold text-gray-900">Subscribers</h1>
        <p className="mt-0.5 text-sm text-gray-500">People who gave their email to get Cozi updates</p>
      </div>

      <div className="mb-4 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {cards.map((c) => (
          <div key={c.label} className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm sm:p-5">
            <p className="mb-1 text-xs font-medium uppercase tracking-wide text-gray-500">{c.label}</p>
            {c.value == null ? (
              <p className="text-sm font-medium text-red-700">Couldn&apos;t load</p>
            ) : (
              <p className="text-2xl font-semibold" style={{ color: c.color }}>{c.value.toLocaleString("en-GB")}</p>
            )}
            <p className="mt-0.5 text-xs text-gray-500">{c.sub}</p>
          </div>
        ))}
      </div>

      {page && <p className="mb-8 text-sm text-gray-600">Where confirmed people came from: {sourcesLine(page.sources)}</p>}

      {page?.people ? (
        <>
          <p className="mb-3 text-sm text-gray-600">Newest first. Times are Irish time.</p>
          <SubscriberList people={page.people} totals={page.totals} limit={LIST_LIMIT} seenAt={now.getTime()} />
          <p className="mt-4 text-sm text-gray-600">
            Location is estimated from the internet connection, so it can be wrong, especially the region.
          </p>
        </>
      ) : (
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          Couldn&apos;t load the list of subscribers. Refresh the page to try again.
        </p>
      )}
    </div>
  );
}
