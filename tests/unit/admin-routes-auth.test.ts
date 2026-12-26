import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Every handler under app/api/admin must refuse guests and ordinary signed-in
// customers with 401 BEFORE it touches the database or sends anything. The
// admin client and the email/Resend modules below throw if they are reached,
// so a route that checks too late fails here rather than passing quietly.

let currentUser: { id: string; email: string } | null = null;

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: currentUser } }) },
  }),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => {
    throw new Error("admin database client used before the admin check");
  },
}));

const ADMIN = "owner@example.test";

type Handler = (request: Request, ctx: { params: Promise<Record<string, string>> }) => Promise<Response>;

const ROUTES: Array<{ path: string; load: () => Promise<Record<string, unknown>>; params?: Record<string, string> }> = [
  { path: "categories", load: () => import("@/app/api/admin/categories/route") },
  { path: "categories/[id]", load: () => import("@/app/api/admin/categories/[id]/route"), params: { id: "throws" } },
  { path: "custom-orders", load: () => import("@/app/api/admin/custom-orders/route") },
  { path: "custom-orders/[id]", load: () => import("@/app/api/admin/custom-orders/[id]/route"), params: { id: "x" } },
  { path: "custom-orders/[id]/email", load: () => import("@/app/api/admin/custom-orders/[id]/email/route"), params: { id: "x" } },
  { path: "custom-pieces", load: () => import("@/app/api/admin/custom-pieces/route") },
  { path: "custom-pieces/[slug]", load: () => import("@/app/api/admin/custom-pieces/[slug]/route"), params: { slug: "chunky-throw" } },
  { path: "featured-pieces", load: () => import("@/app/api/admin/featured-pieces/route") },
  { path: "featured-pieces/[id]", load: () => import("@/app/api/admin/featured-pieces/[id]/route"), params: { id: "x" } },
  { path: "hero", load: () => import("@/app/api/admin/hero/route") },
  { path: "orders/[id]", load: () => import("@/app/api/admin/orders/[id]/route"), params: { id: "x" } },
  { path: "products", load: () => import("@/app/api/admin/products/route") },
  { path: "products/[id]", load: () => import("@/app/api/admin/products/[id]/route"), params: { id: "x" } },
  { path: "reviews", load: () => import("@/app/api/admin/reviews/route") },
  { path: "reviews/[id]", load: () => import("@/app/api/admin/reviews/[id]/route"), params: { id: "x" } },
  { path: "subscribers/new", load: () => import("@/app/api/admin/subscribers/new/route") },
  { path: "updates", load: () => import("@/app/api/admin/updates/route") },
  { path: "updates/[id]", load: () => import("@/app/api/admin/updates/[id]/route"), params: { id: "x" } },
  { path: "updates/[id]/send", load: () => import("@/app/api/admin/updates/[id]/send/route"), params: { id: "x" } },
  { path: "updates/[id]/test", load: () => import("@/app/api/admin/updates/[id]/test/route"), params: { id: "x" } },
  { path: "updates/preview", load: () => import("@/app/api/admin/updates/preview/route") },
  { path: "updates/recipients", load: () => import("@/app/api/admin/updates/recipients/route") },
];

const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"] as const;

function request(path: string, method: string): Request {
  return new Request(`http://localhost/api/admin/${path}`, {
    method,
    headers: { "Content-Type": "application/json" },
    ...(method === "GET" ? {} : { body: JSON.stringify({ name: "x", price: 1, status: "shipped" }) }),
  });
}

beforeEach(() => {
  vi.stubEnv("ADMIN_EMAILS", ADMIN);
  vi.stubEnv("UPDATES_TEST_EMAIL", ADMIN);
});

afterEach(() => {
  vi.unstubAllEnvs();
  currentUser = null;
});

describe("admin API routes refuse anyone who isn't an admin", () => {
  const callers = [
    { who: "a guest", user: null },
    { who: "an ordinary signed-in customer", user: { id: "customer-1", email: "customer@example.test" } },
  ];

  for (const route of ROUTES) {
    for (const caller of callers) {
      it(`${route.path}: every method returns 401 for ${caller.who}`, async () => {
        currentUser = caller.user;
        const mod = await route.load();
        const handlers = METHODS.filter((m) => typeof mod[m] === "function");
        expect(handlers.length, "route exports no handlers").toBeGreaterThan(0);

        for (const method of handlers) {
          const res = await (mod[method] as Handler)(request(route.path, method), {
            params: Promise.resolve(route.params ?? {}),
          });
          expect(res.status, `${method} /api/admin/${route.path}`).toBe(401);
        }
      });
    }
  }

  it("covers every route file under app/api/admin", async () => {
    const { readdirSync, statSync } = await import("node:fs");
    const path = await import("node:path");
    const root = path.resolve(process.cwd(), "app/api/admin");
    const found: string[] = [];
    const walk = (dir: string) => {
      for (const entry of readdirSync(dir)) {
        const full = path.join(dir, entry);
        if (statSync(full).isDirectory()) walk(full);
        else if (entry === "route.ts") found.push(path.relative(root, dir));
      }
    };
    walk(root);
    expect(found.sort()).toEqual(ROUTES.map((r) => r.path).sort());
  });
});
