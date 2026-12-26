// What the browser gets about subscribers. Browser-safe: words only, already
// written out by the server (lib/subscribers/read.ts).

export type SubscriberStatus = "confirmed" | "pending" | "unsubscribed";

export interface SubscriberView {
  id: string;
  email: string;
  /** null: not recorded. */
  location: string | null;
  device: string | null;
  /** "26 Dec 2026, 11:59", Irish time. */
  subscribed: string;
  form: string;
  status: SubscriberStatus;
  statusLabel: "Confirmed" | "Pending" | "Link expired" | "Unsubscribed";
  isNew: boolean;
}

/** Someone in the dashboard message. */
export interface NewSubscriber {
  id: string;
  email: string;
  location: string | null;
  device: string | null;
  confirmed: string;
}

export interface NewSubscribers {
  count: number;
  /** The newest three. */
  latest: NewSubscriber[];
}
