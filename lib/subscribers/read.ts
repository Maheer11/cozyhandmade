// Reads public.subscribers for the admin. Server only (service role): the table
// has no public access on purpose. Only the columns the page shows are
// selected, never the token hashes, and email addresses are never logged.

import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import { locationLabel } from "./regions";
import { DEFAULT_WINDOW_MS } from "./seen";
import type { NewSubscribers, SubscriberStatus, SubscriberView } from "./types";

export const LIST_LIMIT = 200;
const LATEST = 3;

interface Row {
  id: string;
  email: string;
  status: SubscriberStatus;
  source: string;
  consent_at: string;
  confirm_expires_at: string | null;
  confirmed_at: string | null;
  country?: string | null;
  region?: string | null;
  device?: string | null;
}

const BASE = "id, email, status, source, consent_at, confirm_expires_at, confirmed_at";
const WITH_DETAILS = `${BASE}, country, region, device`;

const FORMS: Record<string, string> = { intro: "Private access screen", newsletter: "Newsletter form", import: "Imported" };

const irishTime = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Dublin",
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

export function formatIrish(iso: string): string {
  return irishTime.format(new Date(iso));
}

const database = () => createAdminClient() as unknown as SupabaseClient;

type Query = ReturnType<ReturnType<SupabaseClient["from"]>["select"]>;

/** Runs a list query; without the detail columns if migration 025 isn't applied. */
async function rows(db: SupabaseClient, build: (query: Query) => PromiseLike<{ data: unknown; error: { code?: string } | null }>): Promise<Row[]> {
  let { data, error } = await build(db.from("subscribers").select(WITH_DETAILS) as Query);
  if (error?.code === "42703") ({ data, error } = await build(db.from("subscribers").select(BASE) as Query));
  if (error) throw new Error(`subscribers could not be read (${error.code ?? "no code"})`);
  return (data ?? []) as Row[];
}

/** Counted by the database, so it covers everyone. null when it can't be read. */
async function count(query: PromiseLike<{ count: number | null; error: unknown }>): Promise<number | null> {
  try {
    const { count: n, error } = await query;
    return error ? null : n;
  } catch {
    return null;
  }
}

const counting = (db: SupabaseClient) => db.from("subscribers").select("id", { count: "exact", head: true });

function toView(row: Row, since: Date, now: Date): SubscriberView {
  const expired = !row.confirm_expires_at || new Date(row.confirm_expires_at) <= now;
  return {
    id: row.id,
    email: row.email,
    location: locationLabel(row.country, row.region),
    device: row.device ?? null,
    subscribed: formatIrish(row.consent_at),
    form: FORMS[row.source] ?? row.source,
    status: row.status,
    statusLabel:
      row.status === "confirmed" ? "Confirmed" : row.status === "unsubscribed" ? "Unsubscribed" : expired ? "Link expired" : "Pending",
    isNew: row.status === "confirmed" && row.confirmed_at !== null && new Date(row.confirmed_at) > since,
  };
}

export interface SubscribersPage {
  totals: Record<SubscriberStatus | "joinedLast7Days", number | null>;
  /** Confirmed people, by the form they used. */
  sources: Record<"intro" | "newsletter" | "import", number | null>;
  /**
   * The newest LIST_LIMIT of EACH status, newest first, so every filter shows
   * its own newest people. null when the list can't be read.
   */
  people: SubscriberView[] | null;
}

export async function readSubscribersPage(since: Date, now: Date, db: SupabaseClient = database()): Promise<SubscribersPage> {
  const byStatus = (status: SubscriberStatus) => count(counting(db).eq("status", status));
  const bySource = (source: string) => count(counting(db).eq("status", "confirmed").eq("source", source));
  const newest = (status: SubscriberStatus) =>
    rows(db, (q) => q.eq("status", status).order("consent_at", { ascending: false }).limit(LIST_LIMIT));

  const lists = Promise.all([newest("confirmed"), newest("pending"), newest("unsubscribed")]).catch((err: unknown) => {
    console.error("Subscribers page:", err instanceof Error ? err.message : "list failed");
    return null;
  });
  const [confirmed, pending, unsubscribed, joinedLast7Days, intro, newsletter, imported, people] = await Promise.all([
    byStatus("confirmed"),
    byStatus("pending"),
    byStatus("unsubscribed"),
    count(counting(db).eq("status", "confirmed").gt("confirmed_at", new Date(now.getTime() - DEFAULT_WINDOW_MS).toISOString())),
    bySource("intro"),
    bySource("newsletter"),
    bySource("import"),
    lists,
  ]);

  return {
    totals: { confirmed, pending, unsubscribed, joinedLast7Days },
    sources: { intro, newsletter, import: imported },
    people:
      people &&
      people
        .flat()
        .sort((a, b) => new Date(b.consent_at).getTime() - new Date(a.consent_at).getTime())
        .map((row) => toView(row, since, now)),
  };
}

/** People confirmed after `since`: how many, and the newest three. Throws when it can't be read. */
export async function readNewSubscribers(since: Date, db: SupabaseClient = database()): Promise<NewSubscribers> {
  const after = since.toISOString();
  const [total, latest] = await Promise.all([
    count(counting(db).eq("status", "confirmed").gt("confirmed_at", after)),
    rows(db, (q) => q.eq("status", "confirmed").gt("confirmed_at", after).order("confirmed_at", { ascending: false }).limit(LATEST)),
  ]);
  if (total === null) throw new Error("subscribers could not be counted");
  return {
    count: total,
    latest: latest.map((row) => ({
      id: row.id,
      email: row.email,
      location: locationLabel(row.country, row.region),
      device: row.device ?? null,
      confirmed: formatIrish(row.confirmed_at!),
    })),
  };
}
