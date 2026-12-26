// The money rules for a custom order. Server only.
//
// One PaymentIntent per price_version. The row is the lock: every change is
// saved with "only if the version and PaymentIntent are still the ones I read",
// so the owner changing a price and the customer pressing Pay can't both win.

import { randomBytes } from "node:crypto";
import type Stripe from "stripe";
import type { SupabaseClient } from "@supabase/supabase-js";
import { validateShip, type ShipErrors, type ShipInfo } from "@/lib/checkout/address";
import { CHARGE_CURRENCY, MIN_CHARGE_CENTS, STRIPE_CHARGE_CURRENCY, decideIntentAction } from "@/lib/checkout/amounts";
import { customOrderAmounts, isLinkExpired, linkExpiry, termsChanged, type CustomOrderRow, type QuoteFields } from "./orders";

export type ChangeResult =
  | { ok: true; row: CustomOrderRow }
  | { ok: false; status: number; error: string };

const PAYING = "The customer has just paid, or is paying right now, so this can't be changed. Reload in a minute to see the result.";
const MOVED = "This order changed while you were editing. Reload the page and try again.";
const PAID = "This order is already paid, so it can't be changed.";

/** 32 random bytes: the only thing that opens the payment page. */
export function newPayToken(): string {
  return randomBytes(32).toString("base64url");
}

const MONEY_MOVING = new Set(["succeeded", "processing", "requires_capture"]);

/** Cancels an unpaid PaymentIntent. "paying" = money has moved or is moving. */
export async function releaseIntent(stripe: () => Stripe, intentId: string | null): Promise<"released" | "paying"> {
  if (!intentId) return "released";
  const outcome = (status: string) => (status === "canceled" ? "released" : MONEY_MOVING.has(status) ? "paying" : null);
  const before = outcome((await stripe().paymentIntents.retrieve(intentId)).status);
  if (before) return before;
  try {
    await stripe().paymentIntents.cancel(intentId);
    return "released";
  } catch (err) {
    // It may have been paid between the two calls. Ask Stripe again.
    const after = outcome((await stripe().paymentIntents.retrieve(intentId)).status);
    if (after) return after;
    throw err;
  }
}

/** Saves a change only if nobody else changed the order since `row` was read. */
export async function updateIfUnchanged(db: SupabaseClient, row: CustomOrderRow, patch: Partial<CustomOrderRow>): Promise<CustomOrderRow | null> {
  const query = db.from("custom_orders").update(patch).eq("id", row.id).eq("price_version", row.price_version).eq("status", row.status);
  const { data, error } = await (row.payment_intent_id
    ? query.eq("payment_intent_id", row.payment_intent_id)
    : query.is("payment_intent_id", null)
  ).select("*");
  if (error) throw new Error(`custom_orders update failed: ${error.message}`);
  return ((data ?? []) as CustomOrderRow[])[0] ?? null;
}

/** Creates the link, or changes what was agreed. The link itself never changes. */
export async function saveQuote(db: SupabaseClient, stripe: () => Stripe, row: CustomOrderRow, quote: QuoteFields): Promise<ChangeResult> {
  if (row.status === "paid") return { ok: false, status: 409, error: PAID };
  const patch: Partial<CustomOrderRow> = {
    ...quote,
    status: "link_sent",
    pay_token: row.pay_token ?? newPayToken(),
    link_expires_at: linkExpiry(),
  };
  if (row.pay_token && termsChanged(row, quote)) {
    if ((await releaseIntent(stripe, row.payment_intent_id)) === "paying") return { ok: false, status: 409, error: PAYING };
    patch.price_version = row.price_version + 1;
    patch.payment_intent_id = null;
  }
  const saved = await updateIfUnchanged(db, row, patch);
  return saved ? { ok: true, row: saved } : { ok: false, status: 409, error: MOVED };
}

export async function extendLink(db: SupabaseClient, row: CustomOrderRow): Promise<ChangeResult> {
  if (row.status === "paid") return { ok: false, status: 409, error: PAID };
  if (row.status !== "link_sent") return { ok: false, status: 409, error: "There's no payment link to extend." };
  const saved = await updateIfUnchanged(db, row, { link_expires_at: linkExpiry() });
  return saved ? { ok: true, row: saved } : { ok: false, status: 409, error: MOVED };
}

export async function cancelCustomOrder(db: SupabaseClient, stripe: () => Stripe, row: CustomOrderRow): Promise<ChangeResult> {
  if (row.status === "paid") return { ok: false, status: 409, error: PAID };
  if (row.status === "cancelled") return { ok: true, row };
  if ((await releaseIntent(stripe, row.payment_intent_id)) === "paying") return { ok: false, status: 409, error: PAYING };
  const saved = await updateIfUnchanged(db, row, { status: "cancelled", price_version: row.price_version + 1, payment_intent_id: null });
  return saved ? { ok: true, row: saved } : { ok: false, status: 409, error: MOVED };
}

/* ── The customer pays ───────────────────────────────────────────────────── */

export type PayState = "open" | "paid" | "cancelled" | "expired" | "not_found";

const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export async function findByToken(db: SupabaseClient, token: string): Promise<CustomOrderRow | null> {
  if (!TOKEN_PATTERN.test(token)) return null;
  const { data, error } = await db.from("custom_orders").select("*").eq("pay_token", token).maybeSingle();
  if (error) throw new Error(`custom_orders lookup failed: ${error.message}`);
  return data as CustomOrderRow | null;
}

export function payState(row: CustomOrderRow | null, now: Date = new Date()): PayState {
  if (!row) return "not_found";
  if (row.status === "paid") return "paid";
  if (row.status === "cancelled") return "cancelled";
  if (row.status !== "link_sent") return "not_found";
  return isLinkExpired(row, now) ? "expired" : "open";
}

export interface PayRequest {
  /** The checkout's own fields; for pickup only the contact ones are needed. */
  ship: ShipInfo;
  /** What the page showed. Compared, never charged. */
  expectedTotalCents: number;
  priceVersion: number;
}

export type PayResult =
  | { ok: true; clientSecret: string; paymentIntentId: string }
  | { ok: false; status: number; code: string; error: string; paymentIntentId?: string };

const REFUSED: Record<Exclude<PayState, "open">, { status: number; error: string }> = {
  paid: { status: 409, error: "This order is already paid." },
  cancelled: { status: 410, error: "This order was cancelled." },
  expired: { status: 410, error: "This payment link has expired." },
  not_found: { status: 404, error: "We couldn't find this order." },
};

const CONTACT_KEYS = ["firstName", "lastName", "email", "phone"] as const;
const SHIP_KEYS = [...CONTACT_KEYS, "address", "city", "postcode", "state"] as const;

/** The checkout's rules; for pickup, only the contact details count. */
export function payErrors(ship: ShipInfo, method: CustomOrderRow["delivery_method"]): ShipErrors {
  const errors = validateShip(ship);
  if (method !== "pickup") return errors;
  return Object.fromEntries(Object.entries(errors).filter(([k]) => (CONTACT_KEYS as readonly string[]).includes(k)));
}

export function parsePayRequest(raw: unknown): PayRequest | null {
  const b = (raw ?? {}) as Record<string, unknown>;
  const s = b.ship as Record<string, unknown> | undefined;
  if (typeof s !== "object" || s === null || !Number.isInteger(b.expected_total_cents) || !Number.isInteger(b.price_version)) return null;
  const ship = { country: "" } as ShipInfo;
  for (const key of SHIP_KEYS) {
    const value = s[key] ?? "";
    if (typeof value !== "string" || value.length > 200) return null;
    ship[key] = value.trim();
  }
  return { ship, expectedTotalCents: b.expected_total_cents as number, priceVersion: b.price_version as number };
}

const PRICE_CHANGED: PayResult = {
  ok: false, status: 409, code: "price_changed",
  error: "This order has just been updated. Please check the new details, then press Pay again.",
};

/**
 * Called when the customer presses Pay. Returns the one PaymentIntent for this
 * order at this price: made once, reused after a decline, never a second one.
 */
export async function startPayment(db: SupabaseClient, stripe: Stripe, token: string, req: PayRequest, now: Date = new Date()): Promise<PayResult> {
  const found = await findByToken(db, token);
  const state = payState(found, now);
  if (state !== "open" || !found) {
    const refused = REFUSED[state === "open" ? "not_found" : state];
    return { ok: false, code: state, ...refused, ...(state === "paid" && found?.payment_intent_id ? { paymentIntentId: found.payment_intent_id } : {}) };
  }
  let row = found;

  const pickup = row.delivery_method === "pickup";
  const ship: ShipInfo = { ...req.ship, country: pickup ? "IE" : row.delivery_country ?? "" };
  const problem = Object.values(payErrors(ship, row.delivery_method))[0];
  if (problem) return { ok: false, status: 400, code: "invalid", error: problem };

  const amounts = customOrderAmounts(row);
  if (!amounts || amounts.totalCents < MIN_CHARGE_CENTS) return { ok: false, status: 400, code: "invalid", error: "This order can't be paid online. Please message us." };
  if (amounts.totalCents !== req.expectedTotalCents || row.price_version !== req.priceVersion) return PRICE_CHANGED;

  let intent: Stripe.PaymentIntent | null = null;
  if (row.payment_intent_id) {
    intent = await stripe.paymentIntents.retrieve(row.payment_intent_id);
    const action = decideIntentAction(intent, amounts.totalCents).kind;
    if (action === "already_paid") {
      return { ok: false, status: 409, code: "already_paid", error: "This order is already paid.", paymentIntentId: intent.id };
    }
    if (action === "update_amount") throw new Error(`custom order ${row.id}: ${intent.id} has a different amount at the same price version`);
    if (action === "restart") {
      // Cancelled in Stripe but not here (e.g. from the dashboard). Same order,
      // same price: move to the next version so a new one can be made.
      const next = await updateIfUnchanged(db, row, { price_version: row.price_version + 1, payment_intent_id: null });
      if (!next) return PRICE_CHANGED;
      row = next;
      intent = null;
    }
  }

  if (!intent) {
    // Only values that can't change within a version, so a repeat with the same
    // key always gets the same PaymentIntent back.
    intent = await stripe.paymentIntents.create(
      {
        amount: amounts.totalCents,
        currency: STRIPE_CHARGE_CURRENCY,
        payment_method_types: ["card"],
        metadata: { source: "cozi-handmade-custom-order", custom_order_id: row.id, price_version: String(row.price_version) },
      },
      { idempotencyKey: `custom-order-${row.id}-v${row.price_version}` },
    );
    if (!(await updateIfUnchanged(db, row, { payment_intent_id: intent.id }))) {
      // Someone else changed the order first. Fine if it was this same payment
      // (a double tap); otherwise the price moved, so this one must not be paid.
      const current = await findByToken(db, token);
      if (current?.payment_intent_id !== intent.id || current.price_version !== row.price_version || current.status !== "link_sent") {
        if (current?.payment_intent_id !== intent.id) await releaseIntent(() => stripe, intent.id);
        return PRICE_CHANGED;
      }
    }
  }

  // Saved before the browser can pay: the webhook builds the order from it.
  const name = `${ship.firstName} ${ship.lastName}`;
  const contact = { name, firstName: ship.firstName, lastName: ship.lastName, email: ship.email, phone: ship.phone };
  const staged = {
    user_id: null,
    custom_order_id: row.id,
    items: [{
      item_type: "custom_order", ref_id: row.id, product_name: row.description, product_image: null,
      quantity: 1, unit_price: amounts.subtotalEUR, making_time: row.making_time,
    }],
    delivery_address: pickup
      ? { ...contact, country: "IE", delivery_method: "pickup" }
      : { ...contact, address: ship.address, city: ship.city, postcode: ship.postcode, state: ship.state, country: ship.country, delivery_method: "courier" },
    subtotal_amount: amounts.subtotalEUR,
    shipping_amount: amounts.shippingEUR,
    total_amount: amounts.totalEUR,
    currency: CHARGE_CURRENCY,
  };
  const { error: insertError } = await db.from("pending_stripe_orders").insert({ ...staged, payment_intent_id: intent.id });
  if (insertError) {
    if (insertError.code !== "23505") throw new Error(`could not stage custom order payment: ${insertError.message}`);
    const { error } = await db.from("pending_stripe_orders").update(staged).eq("payment_intent_id", intent.id);
    if (error) throw new Error(`could not stage custom order payment: ${error.message}`);
  }

  // Stripe's own receipt. Separate from create, so a corrected email can't
  // clash with the idempotency key; not worth failing a payment over.
  if (intent.receipt_email !== ship.email) {
    try {
      await stripe.paymentIntents.update(intent.id, { receipt_email: ship.email });
    } catch (err) {
      console.error(`custom order ${row.id}: receipt email not set`, err);
    }
  }
  if (!intent.client_secret) throw new Error(`custom order ${row.id}: ${intent.id} has no client secret`);
  return { ok: true, clientSecret: intent.client_secret, paymentIntentId: intent.id };
}
