// A stand-in for the parts of Stripe a custom order payment uses, with real
// idempotency-key behaviour. Webhook signatures still use the real library.
import Stripe from "stripe";

export interface FakeIntent {
  id: string; status: string; amount: number; amount_received: number; currency: string;
  client_secret: string; receipt_email: string | null;
}

export class FakeStripe {
  intents = new Map<string, FakeIntent>();
  createCalls = 0;
  keys: string[] = [];
  /** Runs just before cancel() acts, to simulate a customer paying at that moment. */
  beforeCancel: (id: string) => void = () => {};
  webhooks = new Stripe("sk_test_unit").webhooks;
  private seen = new Map<string, { params: string; id: string }>();

  constructor(private prefix = "pi_fake") {}

  pay(id: string): FakeIntent {
    const intent = this.intents.get(id)!;
    if (intent.status !== "requires_payment_method") throw new Error(`${id} is ${intent.status}`);
    intent.status = "succeeded";
    intent.amount_received = intent.amount;
    return intent;
  }

  paymentIntents = {
    create: async (params: { amount: number; currency: string }, opts: { idempotencyKey: string }) => {
      const serialized = JSON.stringify(params);
      const before = this.seen.get(opts.idempotencyKey);
      if (before) {
        if (before.params !== serialized) throw new Error("idempotency key reused with different parameters");
        return { ...this.intents.get(before.id)! };
      }
      this.createCalls++;
      this.keys.push(opts.idempotencyKey);
      const id = `${this.prefix}_${this.createCalls}`;
      this.intents.set(id, {
        id, status: "requires_payment_method", amount: params.amount, amount_received: 0,
        currency: params.currency, client_secret: `${id}_secret`, receipt_email: null,
      });
      this.seen.set(opts.idempotencyKey, { params: serialized, id });
      return { ...this.intents.get(id)! };
    },
    retrieve: async (id: string) => ({ ...this.intents.get(id)! }),
    update: async (id: string, patch: Partial<FakeIntent>) => ({ ...Object.assign(this.intents.get(id)!, patch) }),
    cancel: async (id: string) => {
      this.beforeCancel(id);
      const intent = this.intents.get(id)!;
      if (intent.status !== "requires_payment_method") throw new Error(`cannot cancel, status ${intent.status}`);
      intent.status = "canceled";
      return { ...intent };
    },
  };

  asStripe(): Stripe {
    return this as unknown as Stripe;
  }
}

export function signedEvent(eventId: string, intent: FakeIntent, secret: string): Request {
  const payload = JSON.stringify({
    id: eventId, object: "event", type: "payment_intent.succeeded", livemode: false,
    data: { object: { object: "payment_intent", ...intent } },
  });
  const signature = new Stripe("sk_test_unit").webhooks.generateTestHeaderString({ payload, secret });
  return new Request("http://localhost/api/payments/stripe/webhook", { method: "POST", headers: { "stripe-signature": signature }, body: payload });
}
