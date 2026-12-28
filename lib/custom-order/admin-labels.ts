// Words and colours for a custom order's status in the admin.

import { isLinkExpired, type CustomOrderRow, type CustomOrderStatus } from "./orders";

export const STATUS_STYLE: Record<CustomOrderStatus, string> = {
  requested: "bg-amber-100 text-amber-900",
  link_sent: "bg-blue-100 text-blue-900",
  half_paid: "bg-peach text-brown",
  paid: "bg-green-100 text-green-900",
  cancelled: "bg-gray-200 text-gray-700",
};

export function statusLabel(row: CustomOrderRow): string {
  if (row.status === "link_sent") return isLinkExpired(row) ? "Link expired" : "Link sent";
  if (row.status === "half_paid") return !row.balance_requested_at ? "Half paid" : isLinkExpired(row) ? "Half paid, link expired" : "Half paid, rest asked";
  return { requested: "Waiting", paid: "Paid", cancelled: "Cancelled" }[row.status];
}

export function timeAgo(iso: string, now: Date = new Date()): string {
  const minutes = Math.max(0, Math.floor((now.getTime() - new Date(iso).getTime()) / 60000));
  if (minutes < 1) return "just now";
  const [n, unit] = minutes < 60 ? [minutes, "minute"] : minutes < 1440 ? [Math.floor(minutes / 60), "hour"] : [Math.floor(minutes / 1440), "day"];
  return `${n} ${unit}${n === 1 ? "" : "s"} ago`;
}
