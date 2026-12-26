"use client";

// The admin's navigation on phones and tablets: a top bar with a menu holding
// the same links as the desktop sidebar.

import Link from "next/link";
import { useState } from "react";
import AdminNav from "@/components/AdminNav";
import { useNewSubscribers } from "./NewSubscribers";

export default function AdminTopBar({ waitingCustomOrders }: { waitingCustomOrders: number }) {
  const [open, setOpen] = useState(false);
  const newSubscribers = useNewSubscribers().shown.count;
  const total = waitingCustomOrders + newSubscribers;
  return (
    <div className="sticky top-0 z-40 bg-[#2C1810] text-white lg:hidden" style={{ paddingTop: "env(safe-area-inset-top, 0px)" }}>
      <div className="flex h-14 items-center justify-between px-4">
        <Link href="/admin" className="text-base font-semibold">Cozi Handmade admin</Link>
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-controls="admin-menu"
          className="flex h-11 items-center gap-2 rounded-lg bg-white/10 px-4 text-sm font-medium"
        >
          {open ? "Close" : "Menu"}
          {!open && total > 0 && (
            <span className="min-w-5 rounded-full bg-[#F7D9C0] px-1.5 text-center text-xs font-semibold leading-5 text-[#4D1808]">
              <span aria-hidden="true">{total}</span>
              <span className="sr-only">
                {waitingCustomOrders} custom {waitingCustomOrders === 1 ? "order" : "orders"} waiting, {newSubscribers} new{" "}
                {newSubscribers === 1 ? "subscriber" : "subscribers"}
              </span>
            </span>
          )}
        </button>
      </div>
      {open && (
        <div id="admin-menu" className="max-h-[calc(100dvh-3.5rem)] overflow-y-auto border-t border-white/10">
          <AdminNav waitingCustomOrders={waitingCustomOrders} onNavigate={() => setOpen(false)} />
          <Link href="/" className="block border-t border-white/10 px-6 py-4 text-sm text-white/70">← Back to store</Link>
        </div>
      )}
    </div>
  );
}
