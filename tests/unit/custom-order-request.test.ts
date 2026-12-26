// POST /api/custom-order-request with the real email template, an in-memory
// database and a mocked email provider (fetch): nothing is actually sent.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FakeSupabase } from "./helpers/fakeSupabase";

interface ResendBody { to: string[]; subject: string; text: string; reply_to?: string }

let sent: ResendBody[];
let emailWorks: boolean;
let db: FakeSupabase | null;

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => {
    if (!db) throw new Error("database unreachable");
    return db;
  },
}));

async function loadRoute() {
  // Fresh module per test, so each starts with an empty rate limiter.
  vi.resetModules();
  return (await import("@/app/api/custom-order-request/route")).POST;
}

function post(POST: (r: Request) => Promise<Response>, body: unknown, ip = "203.0.113.7") {
  return POST(new Request("http://localhost/api/custom-order-request", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-forwarded-for": ip },
    body: JSON.stringify(body),
  }));
}

const valid = {
  name: "Sarah", email: "sarah@example.com", whatsapp: "087 123 4567", country: "IE",
  pieceSlug: "soft-baby-blanket", pieceName: "Soft baby blanket", size: "Medium", colours: "Cream",
  neededBy: "In a month", forWhom: "", notes: "Her initials\nin one corner",
};

describe("POST /api/custom-order-request", () => {
  beforeEach(() => {
    sent = [];
    emailWorks = true;
    db = new FakeSupabase();
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubEnv("RESEND_API_KEY", "re_test");
    vi.stubEnv("RESEND_FROM_EMAIL", "orders@example.com");
    vi.stubEnv("ORDER_NOTIFICATION_EMAILS", "shop@example.com, owner@example.com");
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://shop.example");
    vi.stubGlobal("fetch", vi.fn(async (_url: string, init: RequestInit) => {
      if (!emailWorks) return new Response("down", { status: 500 });
      sent.push(JSON.parse(String(init.body)) as ResendBody);
      return new Response("{}", { status: 200 });
    }));
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("saves the request, then emails the shop a link that opens it", async () => {
    const res = await post(await loadRoute(), valid);
    expect(res.status).toBe(200);
    const row = db!.table("custom_orders")[0];
    expect(row).toMatchObject({
      customer_name: "Sarah", customer_email: "sarah@example.com", customer_whatsapp: "+353871234567",
      delivery_country: "IE", piece_slug: "soft-baby-blanket", size: "Medium", for_whom: null,
    });
    expect((await res.json()).reference).toBe(String(row.id).slice(0, 8).toUpperCase());
    expect(sent).toHaveLength(1);
    expect(sent[0].to).toEqual(["shop@example.com", "owner@example.com"]);
    expect(sent[0].reply_to).toBe("sarah@example.com");
    for (const part of [`https://shop.example/admin/custom-orders/${row.id}`, "+353871234567", "Soft baby blanket", "  Notes: Her initials", "  in one corner"]) {
      expect(sent[0].text).toContain(part);
    }
  });

  it("still emails the shop when saving fails, and says it's the only copy", async () => {
    db = null;
    const res = await post(await loadRoute(), valid);
    expect(res.status).toBe(200);
    expect(sent).toHaveLength(1);
    expect(sent[0].text).toContain("could NOT be saved");
    expect(sent[0].text).not.toContain("/admin/custom-orders/");
  });

  it("a failed email is not the customer's problem once the request is saved", async () => {
    emailWorks = false;
    expect((await post(await loadRoute(), valid)).status).toBe(200);
    expect(db!.table("custom_orders")).toHaveLength(1);
  });

  it("tells the customer only when neither worked", async () => {
    db = null;
    emailWorks = false;
    expect((await post(await loadRoute(), valid)).status).toBe(500);
  });

  it("falls back to ADMIN_EMAIL when ORDER_NOTIFICATION_EMAILS is not set", async () => {
    vi.stubEnv("ORDER_NOTIFICATION_EMAILS", undefined as unknown as string);
    vi.stubEnv("ADMIN_EMAIL", "admin@example.com");
    await post(await loadRoute(), valid);
    expect(sent[0].to).toEqual(["admin@example.com"]);
  });

  it.each([
    ["no name", { name: " " }], ["no email", { email: "" }], ["bad email", { email: "sarah" }], ["no piece", { pieceName: "" }],
    ["bad phone", { whatsapp: "123" }], ["too long", { notes: "x".repeat(3001) }], ["not text", { colours: { a: 1 } }],
  ])("refuses %s", async (_label, patch) => {
    const res = await post(await loadRoute(), { ...valid, ...patch });
    expect(res.status).toBe(400);
    expect(db!.table("custom_orders")).toHaveLength(0);
    expect(sent).toHaveLength(0);
  });

  it("allows 5 requests per visitor per 10 minutes, then 429", async () => {
    const POST = await loadRoute();
    for (let i = 0; i < 5; i++) expect((await post(POST, valid)).status).toBe(200);
    expect((await post(POST, valid)).status).toBe(429);
    expect(sent).toHaveLength(5);
    expect((await post(POST, valid, "198.51.100.9")).status).toBe(200);
  });
});
