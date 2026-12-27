"use client";

// The count of new subscribers, shared by the menu badge, the phone Menu
// button and the dashboard message (docs: lib/subscribers/seen.ts).
//
// The admin layout doesn't re-run when moving between admin pages, so this asks
// again when the tab comes back into view and every minute while it is in view.
// It only fetches the count and never refreshes the page: a refresh would
// re-render the Subscribers page and its "New" labels would vanish.

import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { parseSeen, SEEN_COOKIE } from "@/lib/subscribers/seen";
import type { NewSubscribers } from "@/lib/subscribers/types";

const PAGE = "/admin/subscribers";
const URL_NEW = "/api/admin/subscribers/new";
const CHECK_EVERY_MS = 60_000;
const NONE: NewSubscribers = { count: 0, latest: [] };

interface Shared {
  shown: NewSubscribers;
  markSeen: (seenAt: number) => void;
}

const NewSubscribersContext = createContext<Shared>({ shown: NONE, markSeen: () => {} });

export const useNewSubscribers = () => useContext(NewSubscribersContext);

/** `now` is only to spot a time in the future (an edited cookie). */
function seenFromCookie(now: number): number | null {
  const entry = document.cookie.split("; ").find((c) => c.startsWith(`${SEEN_COOKIE}=`));
  return parseSeen(entry?.slice(SEEN_COOKIE.length + 1), now);
}

/** initial: read by the layout; null when it couldn't be (the first check fills it in). */
export function NewSubscribersProvider({ initial, children }: { initial: NewSubscribers | null; children: ReactNode }) {
  const pathname = usePathname();
  const [current, setCurrent] = useState(initial ?? NONE);
  const [opened, setOpened] = useState(false);
  // The last look in this tab, in case the cookie isn't saved yet (or can't be).
  const lastSeen = useRef<number | null>(null);

  const seen = useCallback(() => {
    // Before a look in this tab, the cookie goes to the server as it is: the
    // server checks it, and this device's own clock may be wrong.
    if (lastSeen.current === null) return seenFromCookie(Infinity);
    const cookie = seenFromCookie(Math.max(Date.now(), lastSeen.current));
    return Math.max(lastSeen.current, cookie ?? 0);
  }, []);

  const check = useCallback(async () => {
    const since = seen();
    try {
      const res = await fetch(since === null ? URL_NEW : `${URL_NEW}?since=${since}`, { cache: "no-store" });
      if (!res.ok) return; // keep the last number
      const next = (await res.json()) as NewSubscribers;
      // The page was opened while this was on its way: its answer is out of date.
      if (seen() === since) setCurrent(next);
    } catch {
      // Offline: keep the last number.
    }
  }, [seen]);

  const markSeen = useCallback(
    (seenAt: number) => {
      setOpened(true);
      // An older copy of the page (the browser's Back button) must not turn
      // people already seen into new ones.
      const before = lastSeen.current ?? seenFromCookie(Math.max(Date.now(), seenAt)) ?? 0;
      if (before >= seenAt) return;
      lastSeen.current = seenAt;
      setCurrent(NONE);
      fetch(URL_NEW, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ seenAt: String(seenAt) }),
        keepalive: true,
      }).catch(() => {});
    },
    [],
  );

  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | undefined;
    const stop = () => clearInterval(timer);
    const start = () => {
      stop();
      timer = setInterval(check, CHECK_EVERY_MS);
    };
    const onVisibility = () => {
      if (document.hidden) return stop();
      void check();
      start();
    };
    if (!document.hidden) start();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [check]);

  // First paint of the Subscribers page itself: already clear.
  const clear = pathname === PAGE && !opened;
  const value = useMemo(() => ({ shown: clear ? NONE : current, markSeen }), [clear, current, markSeen]);
  return <NewSubscribersContext.Provider value={value}>{children}</NewSubscribersContext.Provider>;
}

/** Dashboard message above the number cards. Nothing when nobody is new. */
export function NewSubscribersMessage() {
  const { shown } = useNewSubscribers();
  if (shown.count === 0) return null;
  return (
    <section aria-label="New subscribers" className="mb-6 rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="font-semibold text-gray-900">
          {shown.count} new {shown.count === 1 ? "subscriber" : "subscribers"} since you last looked
        </h2>
        <Link href={PAGE} className="text-sm font-medium text-burgundy underline underline-offset-2">
          View all
        </Link>
      </div>
      <ul className="mt-3 divide-y divide-gray-100">
        {shown.latest.map((p) => (
          <li key={p.id} className="py-2.5 text-sm">
            <p className="font-medium text-gray-900 [overflow-wrap:anywhere]">{p.email}</p>
            <p className="mt-0.5 text-gray-600">
              {p.location ?? "Location not recorded"} · {p.device ?? "Device not recorded"} · {p.confirmed}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
