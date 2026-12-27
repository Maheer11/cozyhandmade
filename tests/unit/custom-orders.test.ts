// Custom orders without a database: phone numbers, countries, what the owner
// types, and the money rules for paying, changing and cancelling.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { normaliseCountry, splitCountry } from "@/lib/custom-order/country";
import { payLinkEmail } from "@/lib/custom-order/link-email";
import { customerWhatsAppUrl, payLinkWhatsAppMessage } from "@/lib/custom-order/messages";
import {
  LINK_DAYS, customOrderAmounts, defaultDescription, linkExpiry, parseEuro, parseQuote,
  type CustomOrderRow, type QuoteFields,
} from "@/lib/custom-order/orders";
import { cancelCustomOrder, extendLink, newPayToken, saveQuote, startPayment, type PayRequest } from "@/lib/custom-order/payments";
import { normalisePhone } from "@/lib/custom-order/phone";
import { FakeStripe } from "./helpers/fakeStripe";
import { FakeSupabase } from "./helpers/fakeSupabase";

describe("WhatsApp numbers are stored internationally", () => {
  it.each([
    ["087 123 4567", "IE", "+353871234567"],
    ["(087) 123-4567", "IE", "+353871234567"],
    ["353871234567", "IE", "+353871234567"],
    ["+353 (0)87 123 4567", "IE", "+353871234567"],
    ["00353 87 123 4567", "GB", "+353871234567"],
    ["07700 900123", "GB", "+447700900123"],
    ["(415) 555-2671", "US", "+14155552671"],
    ["1 415 555 2671", "CA", "+14155552671"],
    ["+81 90 1234 5678", "Japan", "+819012345678"],
  ])("%s in %s → %s", (raw, country, want) => expect(normalisePhone(raw, country)).toBe(want));

  it.each([["12", "IE"], ["call me", "IE"], ["090 1234 5678", "Japan"], ["555-2671", "US"], ["+353", "IE"]])(
    "refuses %s in %s", (raw, country) => expect(normalisePhone(raw, country)).toBeNull());
});

describe("countries and descriptions", () => {
  it("finds the code, so the right delivery price applies", () => {
    expect(["Spain", " uk ", "ie", "Nigeria", "Japan"].map(normaliseCountry)).toEqual(["ES", "GB", "IE", "NG", "Japan"]);
    expect(splitCountry("ES")).toEqual({ country: "Other", otherCountry: "Spain" });
    expect(splitCountry("GB")).toEqual({ country: "GB", otherCountry: "" });
  });
  it("starts the owner's description from the request", () => {
    const base = { piece_slug: null, piece_name: "Chunky throw", size: "Medium", colours: "wine red", notes: "gift" };
    expect(defaultDescription(base)).toBe("Chunky throw, Medium, wine red");
    expect(defaultDescription({ ...base, piece_name: "Something else", size: null, notes: "A cushion\nfor my sofa" })).toBe("A cushion for my sofa, wine red");
  });
});

const quoteBody = {
  name: "Sarah", email: "", whatsapp: "", country: "IE", description: "Chunky throw", itemPrice: "85,50",
  deliveryPrice: "€12", deliveryMethod: "post", makingTime: "3 to 4 weeks",
};

describe("what the owner types", () => {
  it("reads prices the way people type them", () => {
    expect(["85", "85.5", "85,50", "€ 85", "", "85.555", "-5", "abc"].map(parseEuro)).toEqual([85, 85.5, 85.5, 85, null, null, null, null]);
  });
  it("adds piece and delivery to the cent; pickup is always free", () => {
    const post = parseQuote(quoteBody) as { value: QuoteFields };
    expect(customOrderAmounts(post.value)).toMatchObject({ totalEUR: 97.5, totalCents: 9750 });
    const pickup = parseQuote({ ...quoteBody, deliveryMethod: "pickup", country: "GB" }) as { value: QuoteFields };
    expect(pickup.value).toMatchObject({ delivery_price: 0, delivery_country: "IE" });
  });
  it.each([["description", ""], ["itemPrice", "0"], ["deliveryPrice", ""], ["makingTime", " "], ["name", ""], ["email", "nope"], ["whatsapp", "1"], ["deliveryMethod", "boat"]])(
    "refuses a bad %s", (key, value) => expect(parseQuote({ ...quoteBody, [key]: value })).toHaveProperty("error"));
});

/* ── Paying ── */

const TOKEN = newPayToken();
const NOW = new Date("2026-12-26T12:00:00Z");
const ship = {
  firstName: "Sarah", lastName: "Byrne", email: "sarah@example.com", phone: "0871234567",
  address: "1 Test Street", city: "Cork", postcode: "T12 X1Y2", country: "GB", state: "",
};

function makeRow(patch: Partial<CustomOrderRow> = {}): CustomOrderRow {
  return {
    id: "3b1f9f0e-0000-4000-8000-000000000001", status: "link_sent", customer_name: "Sarah", customer_email: "sarah@example.com",
    customer_whatsapp: "+353871234567", delivery_country: "IE", piece_slug: null, piece_name: "Throw", size: null, colours: null,
    needed_by: null, for_whom: null, notes: null, description: "Chunky throw", item_price: 85, delivery_price: 12, delivery_method: "post",
    making_time: "3 to 4 weeks", pay_token: TOKEN, link_expires_at: linkExpiry(NOW), price_version: 1, payment_intent_id: null,
    order_id: null, link_emailed_at: null, created_at: NOW.toISOString(), updated_at: NOW.toISOString(), ...patch,
  };
}

let fake: FakeSupabase;
let db: SupabaseClient;
let stripe: FakeStripe;
const row = () => fake.table("custom_orders")[0] as unknown as CustomOrderRow;
const pay = (patch: Partial<PayRequest> = {}, now = NOW) =>
  startPayment(db, stripe.asStripe(), TOKEN, { ship, expectedTotalCents: 9700, priceVersion: row().price_version, ...patch }, now);
const quote = (patch: Partial<QuoteFields> = {}): QuoteFields => ({
  customer_name: "Sarah", customer_email: null, customer_whatsapp: null, delivery_country: "IE", description: "Chunky throw",
  item_price: 85, delivery_price: 12, delivery_method: "post", making_time: "3 to 4 weeks", ...patch,
});

function setup(patch: Partial<CustomOrderRow> = {}) {
  fake = new FakeSupabase({ pending_stripe_orders: ["payment_intent_id"] });
  fake.table("custom_orders").push({ ...makeRow(patch) });
  db = fake as unknown as SupabaseClient;
  stripe = new FakeStripe();
}
beforeEach(() => setup());
afterEach(() => vi.restoreAllMocks());

describe("pressing Pay", () => {
  it("charges the saved price and stages the order before giving out the client secret", async () => {
    const res = await pay();
    expect(res).toMatchObject({ ok: true, clientSecret: "pi_fake_1_secret" });
    expect(stripe.intents.get("pi_fake_1")).toMatchObject({ amount: 9700, currency: "eur", receipt_email: "sarah@example.com" });
    expect(stripe.keys).toEqual([`custom-order-${row().id}-v1`]);
    expect(row().payment_intent_id).toBe("pi_fake_1");
    expect(fake.table("pending_stripe_orders")).toEqual([expect.objectContaining({
      payment_intent_id: "pi_fake_1", custom_order_id: row().id, user_id: null, total_amount: 97, subtotal_amount: 85, shipping_amount: 12, currency: "EUR",
      // The country is the agreed one, whatever the browser sent.
      delivery_address: expect.objectContaining({ name: "Sarah Byrne", country: "IE", delivery_method: "courier" }),
    })]);
  });

  it("a total or price version the page didn't show is refused, and nothing is created", async () => {
    expect(await pay({ expectedTotalCents: 100 })).toMatchObject({ ok: false, status: 409, code: "price_changed" });
    expect(await pay({ priceVersion: 9 })).toMatchObject({ code: "price_changed" });
    expect(stripe.createCalls).toBe(0);
  });

  it.each([
    ["cancelled", { status: "cancelled" as const }], ["paid", { status: "paid" as const, payment_intent_id: "pi_x" }],
    ["expired", { link_expires_at: "2026-12-26T11:59:59Z" }],
  ])("refuses a %s order", async (code, patch) => {
    setup(patch);
    expect(await pay()).toMatchObject({ ok: false, code });
    expect(stripe.createCalls).toBe(0);
  });

  it("refuses an unknown or malformed link", async () => {
    for (const token of [newPayToken(), "", "short"]) {
      expect(await startPayment(db, stripe.asStripe(), token, { ship, expectedTotalCents: 9700, priceVersion: 1 }, NOW)).toMatchObject({ code: "not_found", status: 404 });
    }
  });

  it("post needs an address; pickup needs only contact details", async () => {
    const contactOnly = { ...ship, address: "", city: "", postcode: "" };
    expect(await pay({ ship: contactOnly })).toMatchObject({ ok: false, status: 400 });
    setup({ delivery_method: "pickup", delivery_price: 0 });
    expect(await pay({ ship: contactOnly, expectedTotalCents: 8500 })).toMatchObject({ ok: true });
    expect(fake.table("pending_stripe_orders")[0].delivery_address).toMatchObject({ delivery_method: "pickup" });
  });

  it("a decline, a retry with a new email and a double tap all use ONE payment", async () => {
    await pay();
    await pay({ ship: { ...ship, email: "new@example.com", city: "Galway" } });
    await Promise.all([pay(), pay()]);
    expect(stripe.createCalls).toBe(1);
    expect(fake.table("pending_stripe_orders")).toHaveLength(1);
  });

  it("two first taps at the same moment share one payment", async () => {
    const results = await Promise.all([pay(), pay()]);
    expect(results.map((r) => r.ok && r.paymentIntentId)).toEqual(["pi_fake_1", "pi_fake_1"]);
  });

  it("never charges again once paid, even before the webhook arrives", async () => {
    await pay();
    stripe.pay("pi_fake_1");
    expect(await pay()).toMatchObject({ ok: false, code: "already_paid", paymentIntentId: "pi_fake_1" });
  });

  it("cancels its own payment if the owner changes the price at that moment", async () => {
    const create = stripe.paymentIntents.create;
    stripe.paymentIntents.create = async (...args) => {
      const intent = await create(...args);
      Object.assign(row(), { price_version: 2, item_price: 200 });
      return intent;
    };
    expect(await pay()).toMatchObject({ ok: false, code: "price_changed" });
    expect(stripe.intents.get("pi_fake_1")!.status).toBe("canceled");
    expect(fake.table("pending_stripe_orders")).toHaveLength(0);
  });

  it("a payment cancelled from the Stripe dashboard is replaced by a new one", async () => {
    await pay();
    await stripe.paymentIntents.cancel("pi_fake_1");
    expect(await pay()).toMatchObject({ ok: true, paymentIntentId: "pi_fake_2" });
    expect(row().price_version).toBe(2);
  });

  it("gives out no client secret when the order can't be staged", async () => {
    fake.insertRow = () => ({ data: null, error: { message: "down" } });
    await expect(pay()).rejects.toThrow(/stage/);
  });
});

describe("the owner changes or cancels", () => {
  it("creates a private link that lasts 7 days, and keeps the same one after changes", async () => {
    setup({ status: "requested", pay_token: null, item_price: null, delivery_price: null, link_expires_at: null });
    const first = await saveQuote(db, () => stripe.asStripe(), row(), quote());
    if (!first.ok) throw new Error(first.error);
    expect(first.row.status).toBe("link_sent");
    expect(first.row.pay_token).toMatch(/^[\w-]{43}$/);
    expect(LINK_DAYS).toBe(7);
    expect(new Date(first.row.link_expires_at!).getTime() - Date.now()).toBeGreaterThan(6.99 * 86_400_000);
    const token = first.row.pay_token;
    const second = await saveQuote(db, () => stripe.asStripe(), { ...row() }, quote({ item_price: 90 }));
    expect(second).toMatchObject({ ok: true, row: { pay_token: token, price_version: 2, item_price: 90 } });
  });

  it("a new price cancels the old payment first; the next Pay makes a new one", async () => {
    await pay();
    await saveQuote(db, () => stripe.asStripe(), { ...row() }, quote({ item_price: 90 }));
    expect(stripe.intents.get("pi_fake_1")!.status).toBe("canceled");
    expect(row()).toMatchObject({ price_version: 2, payment_intent_id: null });
    expect(await pay({ expectedTotalCents: 10200 })).toMatchObject({ ok: true, paymentIntentId: "pi_fake_2" });
    expect(stripe.intents.get("pi_fake_2")!.amount).toBe(10200);
  });

  it("changing only contact details or extending leaves the payment alone", async () => {
    await pay();
    await saveQuote(db, () => stripe.asStripe(), { ...row() }, quote({ customer_email: "x@example.com" }));
    await extendLink(db, { ...row() });
    expect(stripe.intents.get("pi_fake_1")!.status).toBe("requires_payment_method");
    expect(row().price_version).toBe(1);
  });

  it("cancelling cancels the payment, and the link stops working", async () => {
    await pay();
    expect(await cancelCustomOrder(db, () => stripe.asStripe(), { ...row() })).toMatchObject({ ok: true });
    expect(stripe.intents.get("pi_fake_1")!.status).toBe("canceled");
    expect(await pay()).toMatchObject({ code: "cancelled" });
  });

  it("refuses to change or cancel once the customer has paid, even mid-cancel", async () => {
    await pay();
    stripe.beforeCancel = (id) => { if (stripe.intents.get(id)!.status !== "succeeded") stripe.pay(id); };
    expect(await cancelCustomOrder(db, () => stripe.asStripe(), { ...row() })).toMatchObject({ ok: false, status: 409 });
    expect(await saveQuote(db, () => stripe.asStripe(), { ...row() }, quote({ item_price: 1 }))).toMatchObject({ ok: false, status: 409 });
    expect(row()).toMatchObject({ status: "link_sent", item_price: 85, price_version: 1 });
  });

  it("refuses to save over a change made since the page was opened", async () => {
    const stale = { ...row() };
    await saveQuote(db, () => stripe.asStripe(), { ...row() }, quote({ item_price: 90 }));
    expect(await saveQuote(db, () => stripe.asStripe(), stale, quote({ item_price: 70 }))).toMatchObject({ ok: false, status: 409 });
    expect(row().item_price).toBe(90);
  });
});

describe("the messages", () => {
  const url = `https://shop.example/pay/${TOKEN}`;
  it("WhatsApp has the piece, total, making time and link, and opens the customer's chat", () => {
    const text = payLinkWhatsAppMessage(makeRow(), url);
    for (const part of ["Chunky throw", "€97.00", "3 to 4 weeks", url]) expect(text).toContain(part);
    expect(customerWhatsAppUrl("+353871234567", text)).toMatch(/^https:\/\/wa\.me\/353871234567\?text=/);
    expect(customerWhatsAppUrl(null, text)).toMatch(/^https:\/\/wa\.me\/\?text=/);
  });
  it("the email has the same, with a button, and no unsafe HTML", () => {
    const email = payLinkEmail(makeRow({ description: "<b>Throw</b>" }), "https://shop.example");
    for (const part of [`href="${url}"`, "€97.00", "3 to 4 weeks", "&lt;b&gt;Throw"]) expect(email.html).toContain(part);
    expect(email.text).toContain(url);
  });
});
