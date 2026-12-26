import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import Link from "next/link";
import AdminNav from "@/components/AdminNav";
import AdminTopBar from "@/components/admin/AdminTopBar";
import { NewSubscribersProvider } from "@/components/admin/NewSubscribers";
import { readNewSubscribers } from "@/lib/subscribers/read";
import { newSince, SEEN_COOKIE } from "@/lib/subscribers/seen";
import type { NewSubscribers } from "@/lib/subscribers/types";
import { createAdminClient } from "@/lib/supabase/admin";
import type { SupabaseClient } from "@supabase/supabase-js";
import { isAdminEmail } from "@/lib/auth/isAdmin";

/** Requests with no price yet. 0 when it can't be read (e.g. before migration 024). */
async function countWaiting(): Promise<number> {
  const db = createAdminClient() as unknown as SupabaseClient;
  const { count } = await db.from("custom_orders").select("id", { count: "exact", head: true }).eq("status", "requested");
  return count ?? 0;
}

/** Confirmed since this browser last opened /admin/subscribers. null when it can't be read. */
async function newSubscribers(): Promise<NewSubscribers | null> {
  const seen = (await cookies()).get(SEEN_COOKIE)?.value;
  try {
    return await readNewSubscribers(newSince(seen, Date.now()));
  } catch {
    return null;
  }
}

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  // Signed-out visitors are sent to the login page by proxy.ts, before this.
  if (!user || !isAdminEmail(user.email)) redirect("/");
  const [waiting, joined] = await Promise.all([countWaiting(), newSubscribers()]);

  return (
    <NewSubscribersProvider initial={joined}>
      <div className="min-h-screen lg:flex" style={{ backgroundColor: "#F3F0EB" }}>
        {/* Phones and tablets: a top bar with a menu. From lg: the sidebar. */}
        <AdminTopBar waitingCustomOrders={waiting} />
        <aside className="hidden w-56 shrink-0 lg:flex flex-col" style={{ backgroundColor: "#2C1810" }}>
          <div className="px-5 py-5 border-b border-white/10">
            <p className="text-xs uppercase tracking-[0.2em] text-white/40 font-body mb-0.5">Admin Panel</p>
            <p className="font-heading italic text-lg text-white leading-tight">Cozi Handmade</p>
          </div>

          <AdminNav waitingCustomOrders={waiting} />

          <div className="p-4 border-t border-white/10 space-y-1">
            <Link
              href="/"
              className="flex items-center gap-2 text-xs text-white/40 hover:text-white/70 transition-colors"
            >
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
              </svg>
              Back to store
            </Link>
            <p className="text-xs text-white/25 truncate">{user.email}</p>
          </div>
        </aside>

        {/* Main content */}
        <main className="flex-1 overflow-auto min-h-screen">{children}</main>
      </div>
    </NewSubscribersProvider>
  );
}
