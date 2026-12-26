import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sendAdminNewOrderEmail, sendOrderConfirmationEmail } from "@/lib/email";

let sent: { text: string }[];
const base = {
  to: "sarah@example.com", orderId: "ab12cd34-0000-4000-8000-000000000001",
  items: [{ product_name: "Chunky throw", quantity: 1, unit_price: 85 }],
  subtotal: 85, shipping: 12, total: 97, currency: "EUR", chargedAmount: 97, chargedCurrency: "EUR",
  deliveryAddress: { firstName: "Sarah", address: "1 Test Street", country: "IE" },
  estimatedDays: "7-14 business days", placedAt: new Date("2026-12-26T12:00:00Z"),
};

beforeEach(() => {
  sent = [];
  vi.stubEnv("RESEND_API_KEY", "re_test");
  vi.stubEnv("RESEND_FROM_EMAIL", "orders@example.com");
  vi.stubGlobal("fetch", vi.fn(async (_url: string, init: RequestInit) => {
    sent.push(JSON.parse(String(init.body)));
    return new Response("{}", { status: 200 });
  }));
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("order emails", () => {
  it("custom order: the owner's making time and terms, never the stock delivery time or cancellation text", async () => {
    await sendOrderConfirmationEmail({ ...base, customOrder: { makingTime: "3 to 4 weeks", pickup: false, terms: "The agreed terms." } });
    expect(sent[0].text).toContain("Making time: 3 to 4 weeks");
    expect(sent[0].text).toContain("The agreed terms.");
    expect(sent[0].text).toContain("1 Test Street");
    for (const stock of ["7-14", "YOUR RIGHT TO CANCEL", "30-day"]) expect(sent[0].text).not.toContain(stock);
  });

  it("custom pickup says so, to both people", async () => {
    const customOrder = { makingTime: "2 weeks", pickup: true, terms: "T" };
    await sendOrderConfirmationEmail({ ...base, customOrder });
    await sendAdminNewOrderEmail({ ...base, customOrder });
    for (const mail of sent) {
      expect(mail.text).toContain("PICKUP IN DUBLIN");
      expect(mail.text).not.toContain("DELIVERING TO");
    }
  });

  it("a normal order's email keeps its delivery time and cancellation rights", async () => {
    await sendOrderConfirmationEmail(base);
    expect(sent[0].text).toContain("Estimated delivery: 7-14 business days");
    expect(sent[0].text).toContain("YOUR RIGHT TO CANCEL");
    expect(sent[0].text).not.toContain("CUSTOM ORDER TERMS");
  });
});
