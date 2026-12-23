"use client";

import { useCallback, useRef } from "react";
import type { CustomOrderPayload } from "./message";

/**
 * Emails the shop a copy of a custom order request while the customer's
 * WhatsApp link opens. Shared by /custom-order (CustomOrderForm) and the
 * homepage tag (CustomOrderHero).
 *
 * Call the returned function from the WhatsApp link's onClick, without
 * preventing the click: the link itself opens WhatsApp (a real link, so it
 * works even if JavaScript fails). `keepalive` lets the request finish while
 * the page hands over to WhatsApp, and a failure never blocks WhatsApp.
 *
 * The last request sent is remembered, so a double tap (or tapping again after
 * coming back from WhatsApp without changing anything) doesn't email a second
 * copy. Returns true when a request was sent.
 */
export function useCustomOrderSend(): (payload: CustomOrderPayload) => boolean {
  const lastSent = useRef<string | null>(null);

  return useCallback((payload: CustomOrderPayload) => {
    const body = JSON.stringify(payload);
    if (lastSent.current === body) return false;
    lastSent.current = body;
    fetch("/api/custom-order-request", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      keepalive: true,
    }).catch(() => {});
    return true;
  }, []);
}
