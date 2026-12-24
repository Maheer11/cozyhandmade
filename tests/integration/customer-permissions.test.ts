// What a signed-in customer can do to orders and profiles with the public
// anon key, straight against the TEST Supabase project (the guard in
// tests/setup/testEnv.ts refuses any other project). This is exactly what a
// customer could do from the browser console, bypassing the app entirely.
//
// Expects migration 022_lock_down_orders_and_profiles.sql to be applied to
// the test project. Before it is, the write tests fail: that is the hole.
//
// Needs in .env.test: NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY,
// SUPABASE_SERVICE_ROLE_KEY, TEST_CHECKOUT_USER_ID, TEST_CHECKOUT_PASSWORD.
// Every row this creates or changes is removed or restored in afterAll.

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { hasLiveTestCredentials } from "../setup/testEnv";

const USER_ID = process.env.TEST_CHECKOUT_USER_ID;
const PASSWORD = process.env.TEST_CHECKOUT_PASSWORD;
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const canRun = hasLiveTestCredentials && Boolean(USER_ID && PASSWORD && ANON_KEY);

type ProfileMoney = { full_name: string | null; coin_balance: number | null; tier: string | null; total_spent: number | null };

describe.skipIf(!canRun)("customer permissions on orders and profiles (test project)", () => {
  let admin: SupabaseClient;
  let customer: SupabaseClient;
  let seededOrderId: string;
  let originalProfile: ProfileMoney;
  const strayOrderIds: string[] = [];

  beforeAll(async () => {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
    admin = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
    customer = createClient(url, ANON_KEY!, { auth: { persistSession: false } });

    const { data: userData, error: userError } = await admin.auth.admin.getUserById(USER_ID!);
    if (userError || !userData.user?.email) throw new Error(`Test customer not found: ${userError?.message}`);
    const { error: signInError } = await customer.auth.signInWithPassword({ email: userData.user.email, password: PASSWORD! });
    if (signInError) throw new Error(`Test customer sign-in failed: ${signInError.message}`);

    const { data: profile, error: profileError } = await admin
      .from("profiles")
      .select("full_name, coin_balance, tier, total_spent")
      .eq("id", USER_ID!)
      .single();
    if (profileError || !profile) throw new Error(`Test customer has no profile: ${profileError?.message}`);
    originalProfile = profile as ProfileMoney;

    // A real-looking order of the customer's own, created the way the shop
    // creates them: with the service role.
    const { data: order, error: orderError } = await admin
      .from("orders")
      .insert({ user_id: USER_ID, status: "processing", total_amount: 12.34, delivery_address: { note: "permissions test" } })
      .select("id")
      .single();
    if (orderError || !order) throw new Error(`Could not seed an order: ${orderError?.message}`);
    seededOrderId = order.id;
  });

  afterAll(async () => {
    if (!admin) return;
    const ids = [seededOrderId, ...strayOrderIds].filter(Boolean);
    if (ids.length) await admin.from("orders").delete().in("id", ids);
    if (originalProfile) await admin.from("profiles").update(originalProfile).eq("id", USER_ID!);
    await customer?.auth.signOut();
  });

  async function orderStatus(id: string): Promise<string | null> {
    const { data } = await admin.from("orders").select("status").eq("id", id).maybeSingle();
    return (data?.status as string | undefined) ?? null;
  }

  async function profileNow(): Promise<ProfileMoney> {
    const { data } = await admin.from("profiles").select("full_name, coin_balance, tier, total_spent").eq("id", USER_ID!).single();
    return data as ProfileMoney;
  }

  it("can still read their own orders", async () => {
    const { data, error } = await customer.from("orders").select("id, status, order_items(product_name)").eq("id", seededOrderId);
    expect(error).toBeNull();
    expect(data?.map((o) => o.id)).toEqual([seededOrderId]);
  });

  it("cannot insert an order (any status, any total, no payment)", async () => {
    const { data, error } = await customer
      .from("orders")
      .insert({ user_id: USER_ID, status: "delivered", total_amount: 0.01 })
      .select("id");
    for (const row of data ?? []) strayOrderIds.push(row.id);
    expect(data ?? [], "an order was created").toHaveLength(0);
    expect(error).not.toBeNull();
  });

  it("cannot change an order's status", async () => {
    await customer.from("orders").update({ status: "cancelled" }).eq("id", seededOrderId);
    expect(await orderStatus(seededOrderId), "the status changed").toBe("processing");
  });

  it("cannot delete an order", async () => {
    await customer.from("orders").delete().eq("id", seededOrderId);
    expect(await orderStatus(seededOrderId), "the order was deleted").toBe("processing");
  });

  it.each([
    ["coin_balance", { coin_balance: 999999 }],
    ["tier", { tier: "vip" }],
    ["total_spent", { total_spent: 99999 }],
  ] as const)("cannot change their own %s", async (_column, change) => {
    const before = await profileNow();
    await customer.from("profiles").update(change).eq("id", USER_ID!);
    const after = await profileNow();
    expect(
      { coin_balance: after.coin_balance, tier: after.tier, total_spent: after.total_spent },
      "the value changed",
    ).toEqual({
      coin_balance: before.coin_balance,
      tier: before.tier,
      total_spent: before.total_spent,
    });
  });

  it("can still change their own name", async () => {
    const { error } = await customer.from("profiles").update({ full_name: "Permissions Test" }).eq("id", USER_ID!);
    expect(error).toBeNull();
    expect((await profileNow()).full_name).toBe("Permissions Test");
  });
});
