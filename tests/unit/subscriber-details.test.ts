// Location and device saved with a signup. In-memory fakes only: no Supabase,
// no Resend, no emails.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { FakeSupabase } from "./helpers/fakeSupabase";
import { deviceLabel, detailsFromHeaders, type SignupDetails } from "@/lib/subscribe/details";
import { CONSENT_TEXT, createSupabaseStore, requestSignup, type SubscribeDeps } from "@/lib/subscribe/service";

let db: FakeSupabase;
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => db }));

const UA = {
  iphoneSafari: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
  androidChrome: "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
  windowsEdge: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0",
  macSafari: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15",
  instagram: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22B83 Instagram 358.0.0.28.80 (iPhone14,5; iOS 18_1; en_IE)",
  facebook: "Mozilla/5.0 (Linux; Android 14; SM-S911B Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/490.0.0.0;]",
  whatsapp: "Mozilla/5.0 (Linux; Android 14; Pixel 7; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36 WhatsApp/2.24",
};

describe("device labels", () => {
  it.each([
    [UA.iphoneSafari, "iPhone, Safari"],
    [UA.androidChrome, "Android phone, Chrome"],
    [UA.windowsEdge, "Windows computer, Edge"],
    [UA.macSafari, "Mac, Safari"],
    [UA.instagram, "iPhone, Instagram"],
    [UA.facebook, "Android phone, Facebook"],
    [UA.whatsapp, "Android phone, WhatsApp"],
    ["curl/8.4.0", "Unknown device"],
    [`${"x".repeat(50_000)} iPhone`, "Unknown device"],
    [null, null],
    ["  ", null],
  ])("%.60s → %s", (ua, label) => {
    expect(deviceLabel(ua)).toBe(label);
  });
});

describe("reading the headers", () => {
  const read = (h: Record<string, string>) => detailsFromHeaders(new Headers(h));

  it("keeps normal values", () => {
    expect(read({ "x-vercel-ip-country": "NG", "x-vercel-ip-country-region": "LA", "user-agent": UA.iphoneSafari })).toEqual({
      country: "NG", region: "LA", device: "iPhone, Safari",
    });
  });
  it("missing headers are empty", () => {
    expect(read({})).toEqual({ country: null, region: null, device: null });
  });
  it.each([
    { "x-vercel-ip-country": "IRELAND", "x-vercel-ip-country-region": "L" },
    { "x-vercel-ip-country": "<b>", "x-vercel-ip-country-region": "L" },
    { "x-vercel-ip-country": "XX" },
    { "x-vercel-ip-country": "I".repeat(5000) },
  ])("an odd country is empty, and its region with it (%#)", (headers) => {
    expect(read(headers as Record<string, string>)).toMatchObject({ country: null, region: null });
  });
  it("an odd region is empty, the country stays", () => {
    expect(read({ "x-vercel-ip-country": "IE", "x-vercel-ip-country-region": "Leinster'; --" })).toMatchObject({ country: "IE", region: null });
  });
  it("ignores the IP address and city", () => {
    const d = read({ "x-forwarded-for": "203.0.113.9", "x-vercel-ip-city": "Dublin", "x-vercel-ip-country": "IE" });
    expect(JSON.stringify(d)).not.toMatch(/203|Dublin/);
  });
});

describe("saving them", () => {
  const dublin: SignupDetails = { country: "IE", region: "L", device: "iPhone, Safari" };
  const lagos: SignupDetails = { country: "NG", region: "LA", device: "Android phone, Chrome" };
  const START = new Date("2026-12-26T12:00:00Z");
  let now: Date;
  let sent: number;
  let deps: SubscribeDeps;
  const row = () => db.table("subscribers")[0];
  const later = (minutes: number) => { now = new Date(START.getTime() + minutes * 60_000); };

  beforeEach(() => {
    db = new FakeSupabase({ subscribers: ["email"] });
    now = START;
    sent = 0;
    deps = {
      store: createSupabaseStore(),
      resend: {} as SubscribeDeps["resend"], // signing up never calls Resend
      siteUrl: "https://cozihandmade.com",
      now: () => now,
      send: async () => { sent++; return true; },
    };
  });
  /** Signs up, then gives the row an id (the real database does that). */
  async function first(details?: SignupDetails) {
    expect(await requestSignup("a@b.co", "intro", deps, details)).toEqual({ ok: true });
    row().id = "s1";
  }

  it("a new subscriber: saved, with the consent text that was shown", async () => {
    await first(dublin);
    expect(row()).toMatchObject({ ...dublin, status: "pending", consent_text: CONSENT_TEXT.intro });
    expect(CONSENT_TEXT.intro).toContain("We also save your country, region and device type.");
    expect(CONSENT_TEXT.newsletter).toContain("We also save your country, region and device type.");
  });

  it("nothing known: still subscribed", async () => {
    await first();
    expect(row()).toMatchObject({ status: "pending", country: null, region: null, device: null });
    expect(sent).toBe(1);
  });

  it("still pending: fills in only what's empty", async () => {
    await first(dublin);
    later(20);
    await requestSignup("a@b.co", "intro", deps, lagos);
    expect(row()).toMatchObject(dublin);
    row().device = null;
    later(40);
    await requestSignup("a@b.co", "intro", deps, lagos);
    expect(row()).toMatchObject({ country: "IE", region: "L", device: "Android phone, Chrome" });
  });

  it("still pending: never mixes a new region with an old country", async () => {
    await first({ ...dublin, region: null });
    later(20);
    await requestSignup("a@b.co", "intro", deps, lagos);
    expect(row()).toMatchObject({ country: "IE", region: null });
  });

  it("pressed twice within 10 minutes: filled in, no second email", async () => {
    await first();
    later(2);
    expect(await requestSignup("a@b.co", "intro", deps, dublin)).toEqual({ ok: true });
    expect(row()).toMatchObject(dublin);
    expect(sent).toBe(1);
  });

  it("unsubscribed and back again: replaced", async () => {
    await first(dublin);
    row().status = "unsubscribed";
    later(20);
    await requestSignup("a@b.co", "newsletter", deps, { ...lagos, region: null });
    expect(row()).toMatchObject({ status: "pending", country: "NG", region: null, device: "Android phone, Chrome" });
  });

  it("already confirmed: nothing changes", async () => {
    await first(dublin);
    row().status = "confirmed";
    const before = { ...row() };
    later(20);
    expect(await requestSignup("a@b.co", "newsletter", deps, lagos)).toEqual({ ok: true });
    expect(row()).toEqual(before);
    expect(sent).toBe(1);
  });

  it("before migration 025: every kind of signup still works, without the details", async () => {
    db.missingColumns.subscribers = ["country", "region", "device"];
    await first(dublin);
    expect(row()).not.toHaveProperty("country");
    later(2); // throttled: only details to write, so nothing to do
    expect(await requestSignup("a@b.co", "intro", deps, dublin)).toEqual({ ok: true });
    later(20);
    expect(await requestSignup("a@b.co", "intro", deps, dublin)).toEqual({ ok: true });
    expect(sent).toBe(2);
    row().status = "unsubscribed";
    later(40);
    expect(await requestSignup("a@b.co", "intro", deps, dublin)).toEqual({ ok: true });
    expect(row().status).toBe("pending");
    expect(sent).toBe(3);
  });

  it("any other database failure is still reported", async () => {
    db.broken.add("subscribers");
    expect(await requestSignup("a@b.co", "intro", deps, dublin)).toEqual({ ok: false, reason: "unavailable" });
  });
});
