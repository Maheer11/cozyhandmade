import Link from "next/link";
import { createSupabaseUpdateStore, toDto, UpdatesUnavailable } from "@/lib/updates/service";
import type { UpdateDto } from "@/lib/updates/blocks";

// The admin layout has already checked the admin. This page only reads.
export const dynamic = "force-dynamic";

const BADGE: Record<UpdateDto["status"], { label: string; className: string }> = {
  draft: { label: "Draft", className: "bg-gray-100 text-gray-700" },
  sending: { label: "Sending", className: "bg-amber-100 text-amber-800" },
  sent: { label: "Sent", className: "bg-green-100 text-green-800" },
  failed: { label: "Failed", className: "bg-red-100 text-red-700" },
};

function when(iso: string | null): string {
  return iso ? new Date(iso).toLocaleString("en-IE", { dateStyle: "medium", timeStyle: "short" }) : "";
}

function Row({ u }: { u: UpdateDto }) {
  const badge = BADGE[u.status];
  return (
    <li>
      <Link href={`/admin/updates/${u.id}`} className="flex items-center gap-4 px-5 py-4 hover:bg-gray-50 transition-colors">
        <span className={`shrink-0 px-2 py-0.5 rounded-full text-xs font-medium ${badge.className}`}>{badge.label}</span>
        <span className="flex-1 min-w-0">
          <span className="block text-sm font-medium text-gray-900 truncate">{u.subject || "(no subject)"}</span>
          <span className="block text-xs text-gray-500 truncate">
            {u.status === "sent"
              ? `Sent ${when(u.sentAt)} to ${u.recipientCount ?? "?"} subscribers`
              : `Edited ${when(u.updatedAt)}${u.lastError ? ` · ${u.lastError}` : ""}`}
          </span>
        </span>
      </Link>
    </li>
  );
}

export default async function AdminUpdatesPage() {
  let updates: UpdateDto[] = [];
  let problem: string | null = null;
  try {
    updates = (await createSupabaseUpdateStore().list()).map(toDto);
  } catch (err) {
    problem =
      err instanceof UpdatesUnavailable
        ? "The updates table isn't available yet. Apply lib/supabase/migrations/019_product_updates.sql in Supabase."
        : "Couldn't load updates.";
  }

  const drafts = updates.filter((u) => u.status !== "sent");
  const sent = updates.filter((u) => u.status === "sent");

  return (
    <div className="p-8">
      <div className="flex items-center justify-between mb-7">
        <div>
          <h1 className="text-2xl font-semibold text-gray-900">Updates</h1>
          <p className="text-sm text-gray-500 mt-0.5">Product news emailed to everyone in the Cozi circle.</p>
        </div>
        <Link
          href="/admin/updates/new"
          className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-white bg-burgundy transition-opacity hover:opacity-90"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
          </svg>
          New update
        </Link>
      </div>

      {problem && <p className="mb-6 px-4 py-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg">{problem}</p>}

      <section className="mb-8">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-gray-500 mb-3">Drafts</h2>
        {drafts.length ? (
          <ul className="bg-white rounded-xl border border-gray-200 shadow-sm divide-y divide-gray-100">
            {drafts.map((u) => <Row key={u.id} u={u} />)}
          </ul>
        ) : (
          <p className="text-sm text-gray-500">No drafts.</p>
        )}
      </section>

      <section>
        <h2 className="text-sm font-semibold uppercase tracking-wider text-gray-500 mb-3">Sent</h2>
        {sent.length ? (
          <ul className="bg-white rounded-xl border border-gray-200 shadow-sm divide-y divide-gray-100">
            {sent.map((u) => <Row key={u.id} u={u} />)}
          </ul>
        ) : (
          <p className="text-sm text-gray-500">Nothing sent yet.</p>
        )}
      </section>
    </div>
  );
}
