// A custom order from payment link to paid, against the real TEST database and
// migrations 024 and 026. Stripe is a stand-in (tests/unit/helpers/fakeStripe), but the
// webhook's signature check is the real one. No email is sent.
import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { parseQuote, type CustomOrderRow } from "@/lib/custom-order/orders";
import { cancelCustomOrder, requestRest, saveQuote, startPayment } from "@/lib/custom-order/payments";
import { createAdminClient } from "@/lib/supabase/admin";
import { FakeStripe, signedEvent } from "../unit/helpers/fakeStripe";

const SECRET = "whsec_custom_order_test";
const RUN = `it_${randomUUID().slice(0, 8)}`;
const hasDb = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);

let stripe = new FakeStripe();
vi.mock("@/lib/stripe/server", () => ({ getStripe: () => stripe }));
const { POST } = await import("@/app/api/payments/stripe/webhook/route");
const { GET: STATUS } = await import("@/app/api/payments/stripe/status/route");

const ship = {
  firstName: "Test", lastName: "Buyer", email: "buyer@example.test", phone: "+353870000000",
  address: "1 Test Street", city: "Cork", postcode: "T12 X1Y2", country: "IE", state: "",
};
const body = { name: "Integration test", country: "IE", description: "Test throw", itemPrice: "85.10", deliveryPrice: "12", deliveryMethod: "post", makingTime: "3 to 4 weeks" };

describe.skipIf(!hasDb)("custom order payment, real test database", () => {
  const db = (hasDb ? createAdminClient() : null) as unknown as SupabaseClient;
  const orders: string[] = [];
  const intents: string[] = [];
  const events: string[] = [];
  let test = 0;

  const get = async (id: string) => (await db.from("custom_orders").select("*").eq("id", id).single()).data as CustomOrderRow;
  const quote = (patch: object = {}) => {
    const q = parseQuote({ ...body, ...patch });
    if ("error" in q) throw new Error(q.error);
    return q.value;
  };
  async function linked(patch: object = {}): Promise<CustomOrderRow> {
    const { data, error } = await db.from("custom_orders").insert({ customer_name: "Integration test", piece_name: "Test throw" }).select("*").single();
    if (error) throw new Error(error.message);
    orders.push(data.id);
    const saved = await saveQuote(db, () => stripe.asStripe(), data as CustomOrderRow, quote(patch));
    if (!saved.ok) throw new Error(saved.error);
    return saved.row;
  }
  async function press(row: CustomOrderRow, cents = 9710, half = false) {
    const res = await startPayment(db, stripe.asStripe(), row.pay_token!, { ship, expectedTotalCents: cents, priceVersion: row.price_version, half });
    if (res.ok) intents.push(res.paymentIntentId);
    return res;
  }
  async function webhook(name: string, intentId: string) {
    const eventId = `evt_${RUN}_${test}_${name}`;
    events.push(eventId);
    return POST(signedEvent(eventId, stripe.intents.get(intentId)!, SECRET));
  }
  const orderCount = async (id: string) => (await db.from("orders").select("id", { count: "exact", head: true }).eq("id", id)).count;

  beforeEach(() => {
    test++;
    stripe = new FakeStripe(`pi_${RUN}_${test}`);
    vi.stubEnv("STRIPE_WEBHOOK_SECRET", SECRET);
    vi.stubEnv("RESEND_API_KEY", "");
    vi.stubEnv("ORDER_NOTIFICATION_EMAILS", "");
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });
  // Only the rows made here.
  afterAll(async () => {
    if (!hasDb) return;
    await db.from("email_deliveries").delete().in("payment_intent_id", intents);
    await db.from("transactions").delete().in("order_id", orders);
    await db.from("pending_stripe_orders").delete().in("payment_intent_id", intents);
    await db.from("custom_orders").delete().in("id", orders);
    await db.from("orders").delete().in("id", orders);
    await db.from("stripe_webhook_events").delete().in("event_id", events);
  });

  it("pay → webhook (twice) → exactly one normal order with the same reference, and the link shows paid", async () => {
    const row = await linked();
    const started = await press(row);
    if (!started.ok) throw new Error(started.error);
    expect((await (await STATUS(new Request(`http://localhost/x?payment_intent_id=${started.paymentIntentId}`))).json()).status).toBe("pending");
    stripe.pay(started.paymentIntentId);

    expect((await webhook("a", started.paymentIntentId)).status).toBe(200);
    expect((await webhook("a", started.paymentIntentId)).status).toBe(200);
    expect((await webhook("b", started.paymentIntentId)).status).toBe(200);

    expect(await get(row.id)).toMatchObject({ status: "paid", order_id: row.id, payment_intent_id: started.paymentIntentId });
    const { data: order } = await db.from("orders").select("*, order_items(*)").eq("id", row.id).single();
    expect(order).toMatchObject({ status: "processing", user_id: null, total_amount: 97.1, subtotal_amount: 85.1, shipping_amount: 12 });
    expect(order.delivery_address).toMatchObject({ name: "Test Buyer", city: "Cork", delivery_method: "courier" });
    expect(order.order_items).toEqual([expect.objectContaining({ product_name: "Test throw", quantity: 1, unit_price: 85.1 })]);
    const { data: tx } = await db.from("transactions").select("amount").eq("order_id", row.id);
    expect(tx).toEqual([{ amount: 97.1 }]);
    expect(await press(await get(row.id))).toMatchObject({ ok: false, code: "paid" });
  }, 60_000);

  it("a new price: the old payment is cancelled, the new one charges the new total", async () => {
    const row = await linked();
    const first = await press(row);
    if (!first.ok) throw new Error(first.error);
    const changed = await saveQuote(db, () => stripe.asStripe(), await get(row.id), quote({ itemPrice: "100" }));
    if (!changed.ok) throw new Error(changed.error);
    expect(changed.row.pay_token).toBe(row.pay_token);
    expect(stripe.intents.get(first.paymentIntentId)!.status).toBe("canceled");
    expect(await press(row)).toMatchObject({ ok: false, code: "price_changed" });
    const second = await press(changed.row, 11200);
    if (!second.ok) throw new Error(second.error);
    stripe.pay(second.paymentIntentId);
    await webhook("a", second.paymentIntentId);
    expect((await db.from("orders").select("total_amount").eq("id", row.id).single()).data).toEqual({ total_amount: 112 });
  }, 60_000);

  it("half now, the rest later: one order, two payments, paid in full at the end", async () => {
    const row = await linked({ allowSplit: true });
    const first = await press(row, 4255, true);
    if (!first.ok) throw new Error(first.error);
    stripe.pay(first.paymentIntentId);
    expect((await webhook("a", first.paymentIntentId)).status).toBe(200);
    await webhook("a2", first.paymentIntentId);
    expect(await get(row.id)).toMatchObject({ status: "half_paid", deposit_amount: 42.55, deposit_intent_id: first.paymentIntentId, payment_intent_id: null, order_id: row.id });
    expect((await db.from("orders").select("total_amount").eq("id", row.id).single()).data).toEqual({ total_amount: 97.1 });
    expect(await press(await get(row.id), 5455)).toMatchObject({ ok: false, code: "half_paid" });

    expect(await requestRest(db, await get(row.id))).toMatchObject({ ok: true });
    const second = await press(await get(row.id), 5455);
    if (!second.ok) throw new Error(second.error);
    stripe.pay(second.paymentIntentId);
    await webhook("b", second.paymentIntentId);
    await webhook("b2", second.paymentIntentId);
    expect((await get(row.id)).status).toBe("paid");
    expect(await orderCount(row.id)).toBe(1);
    const { data: tx } = await db.from("transactions").select("amount").eq("order_id", row.id).order("amount");
    expect(tx).toEqual([{ amount: 42.55 }, { amount: 54.55 }]);
  }, 60_000);

  it("wrong amount received: no order", async () => {
    const row = await linked();
    const started = await press(row);
    if (!started.ok) throw new Error(started.error);
    stripe.pay(started.paymentIntentId).amount_received = 100;
    expect((await webhook("a", started.paymentIntentId)).status).toBe(200);
    expect(await orderCount(row.id)).toBe(0);
    expect((await get(row.id)).status).toBe("link_sent");
  }, 60_000);

  it("a second payment for a paid order, and one for a cancelled order, never create an order", async () => {
    const row = await linked();
    const started = await press(row);
    if (!started.ok) throw new Error(started.error);
    // Another payment staged for the same order (should be impossible; the database still refuses it).
    const other = await stripe.paymentIntents.create({ amount: 9710, currency: "eur" }, { idempotencyKey: "other" });
    intents.push(other.id);
    const { data: staged } = await db.from("pending_stripe_orders").select("*").eq("payment_intent_id", started.paymentIntentId).single();
    await db.from("pending_stripe_orders").insert({ ...staged, payment_intent_id: other.id });
    stripe.pay(started.paymentIntentId);
    stripe.pay(other.id);
    await webhook("a", started.paymentIntentId);
    expect((await webhook("b", other.id)).status).toBe(200);
    expect(await orderCount(row.id)).toBe(1);
    expect(vi.mocked(console.error).mock.calls.map((c) => String(c[0])).join("\n")).toContain("CUSTOM ORDER NOT RECORDED, refund needed");

    const cancelled = await linked();
    const open = await press(cancelled);
    if (!open.ok) throw new Error(open.error);
    await cancelCustomOrder(db, () => stripe.asStripe(), await get(cancelled.id));
    Object.assign(stripe.intents.get(open.paymentIntentId)!, { status: "succeeded", amount_received: 9710 });
    await webhook("c", open.paymentIntentId);
    expect(await orderCount(cancelled.id)).toBe(0);
  }, 60_000);

  it("two people pressing Pay together get the same single payment", async () => {
    const row = await linked();
    const results = await Promise.all([press(row), press(row)]);
    expect(new Set(results.map((r) => r.ok && r.paymentIntentId)).size).toBe(1);
    expect(stripe.createCalls).toBe(1);
  }, 60_000);
});
