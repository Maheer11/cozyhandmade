// Admin → Subscribers: totals, the list, and who counts as "new". In-memory
// database only.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FakeSupabase, type Row } from "./helpers/fakeSupabase";
import { readNewSubscribers, readSubscribersPage } from "@/lib/subscribers/read";
import { locationLabel } from "@/lib/subscribers/regions";
import { newSince } from "@/lib/subscribers/seen";
import type { SupabaseClient } from "@supabase/supabase-js";

let db: FakeSupabase;
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => db }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { getUser: async () => ({ data: { user: { id: "1", email: "owner@example.test" } } }) } }),
}));

const NOW = new Date("2026-12-26T12:00:00Z");
const HOUR = 3_600_000;
const ago = (hours: number) => new Date(NOW.getTime() - hours * HOUR).toISOString();
let n = 0;

function add(over: Row = {}): Row {
  n++;
  const row: Row = {
    id: `s${n}`, email: `p${n}@example.com`, status: "confirmed", source: "intro", consent_at: ago(2),
    confirm_expires_at: null, confirmed_at: ago(1), country: "NG", region: "LA", device: "iPhone, Safari", ...over,
  };
  db.table("subscribers").push(row);
  return row;
}
const client = () => db as unknown as SupabaseClient;
const page = (since = new Date(ago(24))) => readSubscribersPage(since, NOW, client());

beforeEach(() => {
  db = new FakeSupabase();
  n = 0;
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubEnv("ADMIN_EMAILS", "owner@example.test");
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe("who is new", () => {
  const count = async (cookie: unknown) => (await readNewSubscribers(newSince(cookie, NOW.getTime()), client())).count;

  beforeEach(() => {
    add({ confirmed_at: ago(1) });
    add({ confirmed_at: ago(5) });
    add({ confirmed_at: ago(24 * 6) });
    add({ confirmed_at: ago(24 * 8) });
    add({ status: "pending", confirmed_at: null });
    add({ status: "unsubscribed", confirmed_at: ago(1) });
  });

  it("only people confirmed after the last look", async () => {
    expect(await count(String(NOW.getTime() - 3 * HOUR))).toBe(1);
    expect(await count(String(NOW.getTime() - 6 * HOUR))).toBe(2);
    expect(await count(String(NOW.getTime()))).toBe(0);
  });
  it("no cookie: the last 7 days", async () => {
    expect(await count(undefined)).toBe(3);
  });
  it.each(["", "abc", "12", "-1766750000000", "9999999999999", "1766750000000; x", "1e12", " 1766750000000"])(
    "a broken cookie (%j): the last 7 days", async (cookie) => { expect(await count(cookie)).toBe(3); },
  );
  it("the message shows the newest three, with where, what and when", async () => {
    add({ confirmed_at: ago(0.5), email: "newest@example.com" });
    const { count: total, latest } = await readNewSubscribers(newSince(undefined, NOW.getTime()), client());
    expect(total).toBe(4);
    expect(latest).toHaveLength(3);
    expect(latest[0]).toEqual({ id: "s7", email: "newest@example.com", location: "Lagos, Nigeria", device: "iPhone, Safari", confirmed: "26 Dec 2026, 11:30" });
  });
  it("a failed read throws instead of saying 0", async () => {
    db.broken.add("subscribers");
    await expect(readNewSubscribers(NOW, client())).rejects.toThrow();
  });
});

describe("the page", () => {
  it("totals count everyone, not only the 200 listed", async () => {
    for (let i = 0; i < 250; i++) add({ consent_at: ago(i + 1), confirmed_at: ago(i), source: i < 100 ? "newsletter" : "intro" });
    for (let i = 0; i < 3; i++) add({ status: "pending", confirmed_at: null, consent_at: ago(1000) });
    const p = await page();
    expect(p.totals).toEqual({ confirmed: 250, pending: 3, unsubscribed: 0, joinedLast7Days: 168 });
    expect(p.sources).toEqual({ intro: 150, newsletter: 100, import: 0 });
    expect(p.people!.filter((x) => x.status === "confirmed")).toHaveLength(200);
    // Older than all of those, and still there for the Pending filter.
    expect(p.people!.filter((x) => x.status === "pending")).toHaveLength(3);
    expect(p.people![0].email).toBe("p1@example.com");
  });

  it("tells Pending from Link expired", async () => {
    add({ status: "pending", confirmed_at: null, confirm_expires_at: ago(-1), consent_at: ago(1) });
    add({ status: "pending", confirmed_at: null, confirm_expires_at: ago(1), consent_at: ago(2) });
    add({ status: "pending", confirmed_at: null, confirm_expires_at: NOW.toISOString(), consent_at: ago(3) });
    expect((await page()).people!.map((x) => x.statusLabel)).toEqual(["Pending", "Link expired", "Link expired"]);
  });

  it("marks only newly confirmed people as new", async () => {
    add({ confirmed_at: ago(1), consent_at: ago(1) });
    add({ confirmed_at: ago(30), consent_at: ago(31) });
    add({ status: "unsubscribed", confirmed_at: ago(1), consent_at: ago(40) });
    expect((await page()).people!.map((x) => x.isNew)).toEqual([true, false, false]);
  });

  it("before migration 025: loads, with nothing recorded", async () => {
    add({ country: undefined, region: undefined, device: undefined });
    db.missingColumns.subscribers = ["country", "region", "device"];
    const p = await page();
    expect(p.totals.confirmed).toBe(1);
    expect(p.people![0]).toMatchObject({ location: null, device: null });
  });

  it("a failed read is null, never 0 or an empty list", async () => {
    db.broken.add("subscribers");
    const p = await page();
    expect(p.people).toBeNull();
    expect(Object.values(p.totals)).toEqual([null, null, null, null]);
    expect(Object.values(p.sources)).toEqual([null, null, null]);
  });

  it("sends no token hash to the browser", async () => {
    add({ confirm_token_hash: "secret-1", unsubscribe_token_hash: "secret-2" });
    expect(JSON.stringify(await page())).not.toContain("secret");
  });

  it("shows Irish time in summer too", async () => {
    add({ consent_at: "2026-07-01T10:05:00Z" });
    expect((await page()).people![0].subscribed).toBe("1 Jul 2026, 11:05");
  });
});

describe("location in words", () => {
  it.each([
    ["NG", "LA", "Lagos, Nigeria"], ["IE", "L", "Leinster, Ireland"], ["IE", "D", "Dublin, Ireland"], ["GB", "SCT", "Scotland, United Kingdom"],
    ["US", "CA", "California, United States"], ["FR", "IDF", "France"], ["IE", "??", "Ireland"], ["IE", null, "Ireland"],
    ["QQ", "L", null], ["not a code", null, null], [null, null, null],
  ])("%s-%s → %s", (country, region, label) => expect(locationLabel(country, region)).toBe(label));
});

describe("/api/admin/subscribers/new", () => {
  const load = () => import("@/app/api/admin/subscribers/new/route");
  const url = "http://localhost/api/admin/subscribers/new";
  const post = (body: unknown) => new Request(url, { method: "POST", body: JSON.stringify(body) });

  it("GET: only the count and the newest three, never cached", async () => {
    vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
    add({ confirm_token_hash: "secret" });
    const res = await (await load()).GET(new Request(`${url}?since=${NOW.getTime() - 2 * HOUR}`));
    expect(res.headers.get("cache-control")).toContain("no-store");
    const body = await res.json();
    expect(Object.keys(body)).toEqual(["count", "latest"]);
    expect(Object.keys(body.latest[0]).sort()).toEqual(["confirmed", "device", "email", "id", "location"]);
    expect(body.count).toBe(1);
  });
  it("GET: a failed read is an error, not 0", async () => {
    db.broken.add("subscribers");
    const res = await (await load()).GET(new Request(url));
    expect(res.status).toBe(500);
    expect(await res.json()).not.toHaveProperty("count");
  });
  it("POST: a cookie with only the time, for /admin, one year, Lax, Secure when live", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const seenAt = String(Date.now());
    const res = await (await load()).POST(post({ seenAt }));
    const cookie = res.headers.get("set-cookie")!;
    expect(cookie).toContain(`cozi_subscribers_seen=${seenAt};`);
    expect(cookie).toMatch(/Path=\/admin;/);
    expect(cookie).toMatch(/Max-Age=31536000/);
    expect(cookie).toMatch(/SameSite=lax/i);
    expect(cookie).toMatch(/Secure/);
  });
  it("POST: refuses anything that isn't a past time", async () => {
    for (const seenAt of ["x", 5, null, "9999999999999"]) {
      const res = await (await load()).POST(post({ seenAt }));
      expect(res.status).toBe(400);
      expect(res.headers.get("set-cookie")).toBeNull();
    }
  });
});
