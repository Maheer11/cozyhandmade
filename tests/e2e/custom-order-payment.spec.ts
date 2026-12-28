import { test, expect, type Browser, type FrameLocator, type Page } from "@playwright/test";
import { config as loadEnv } from "dotenv";
import path from "path";
import { customOrderFor, deleteCustomOrderFor, patchCustomOrder, stripeKeyWorks, testCustomer } from "./fixtures/testData";

/**
 * A custom order from request to paid, on a phone (375px) and on a desktop:
 * the customer asks, the owner sets a price in the admin, the customer opens
 * the link. Runs against the TEST project only (playwright.config.ts guards
 * that) and removes what it creates.
 *
 * Requires E2E_ADMIN_EMAIL in .env.test = the email of TEST_CHECKOUT_USER_ID, and migrations 024 and 026.
 *
 * The last two tests pay with Stripe's test cards. They are skipped unless .env.test
 * has a working sk_test_ key; they also need `stripe listen --forward-to
 * <server>/api/payments/stripe/webhook` with its secret in STRIPE_WEBHOOK_SECRET.
 */

const { parsed } = loadEnv({ path: path.resolve(__dirname, "../../.env.test") });
test.skip(!parsed?.E2E_ADMIN_EMAIL, "Set E2E_ADMIN_EMAIL in .env.test to run the custom order payment tests.");

const SIZES = [
  { label: "phone 375px", viewport: { width: 375, height: 812 } },
  { label: "desktop", viewport: { width: 1440, height: 900 } },
];

async function newPage(browser: Browser, viewport: { width: number; height: number }): Promise<Page> {
  const page = await (await browser.newContext({ viewport })).newPage();
  await page.addInitScript(() => {
    try { localStorage.setItem("cozi_intro_v1", "1"); } catch {}
  });
  // Each run is its own visitor for the request limit (5 per 10 minutes).
  const ip = `203.0.113.${Math.floor(Math.random() * 250)}-${Date.now()}`;
  await page.route("**/api/custom-order-request", (route) => route.continue({ headers: { ...route.request().headers(), "x-forwarded-for": ip } }));
  return page;
}

async function expectNoSidewaysScroll(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBe(0);
}

async function sendRequest(page: Page, name: string): Promise<string> {
  await page.goto("/custom-order/chunky-throw");
  await expect(page.getByLabel(/I'd like a/)).toHaveValue("Chunky throw");
  await page.getByLabel(/Colours/).fill("Wine red");
  await page.getByLabel(/Size/).fill("Medium");
  await page.getByRole("link", { name: "Ask for this piece" }).click();
  await page.getByLabel("Your name").fill(name);
  await page.getByLabel("Email").fill("buyer@example.test");
  await page.getByLabel(/WhatsApp number/).fill("087 123 4567");
  await page.getByRole("button", { name: "Send request" }).click();
  await expect(page.getByRole("heading", { name: `Thank you, ${name}.` })).toBeVisible({ timeout: 30_000 });
  const order = await customOrderFor(name);
  await expect(page.getByText(order!.id.slice(0, 8).toUpperCase())).toBeVisible();
  return order!.id;
}

/** Opens an admin page signed out, as from the email: login, then straight back to it. */
async function openAsOwner(page: Page, url: string) {
  await page.goto(url);
  await expect(page).toHaveURL(/\/auth\/login\?next=%2Fadmin%2Fcustom-orders/);
  const owner = await testCustomer();
  await page.locator("#email").fill(owner.email);
  await page.locator("#password").fill(owner.password);
  await page.locator("button[type='submit']").click();
  await page.waitForURL((u) => u.pathname === url, { timeout: 30_000 });
}

async function createLink(page: Page, price: string) {
  await expect(page.getByLabel("What you're making")).toHaveValue("Chunky throw, Medium, Wine red");
  await page.getByLabel(/^Price/).fill(price);
  await page.getByRole("button", { name: "2 kg", exact: true }).click();
  await page.getByRole("button", { name: "3 to 4 weeks" }).click();
  await page.getByRole("button", { name: "Create and email link" }).click();
  await expect(page.getByRole("link", { name: "Send on WhatsApp" })).toBeVisible({ timeout: 30_000 });
}

async function fillDetails(page: Page) {
  for (const [label, value] of [
    ["First Name", "Test"], ["Last Name", "Buyer"], ["Email Address", "buyer@example.test"], ["Phone (for delivery updates)", "+353870000000"],
    ["Street Address", "1 Test Street"], ["City / Town", "Cork"], ["Eircode or postcode", "T12 X1Y2"],
  ]) await page.getByLabel(label).fill(value);
}

/** Replaces Stripe.js with a stand-in card form: the first confirm is declined. */
async function standInStripe(page: Page) {
  await page.route("https://js.stripe.com/**", (route) => route.fulfill({
    contentType: "application/javascript",
    body: `window.Stripe = Object.assign(() => {
      let tries = 0;
      const element = { mount(el) { el.textContent = "Stand-in card form"; }, on() { return element; }, off() { return element; }, once() { return element; }, update() {}, destroy() {}, unmount() {} };
      const elements = { create: () => element, getElement: () => element, update() {}, submit: async () => ({}), fetchUpdates: async () => ({}), on() {}, off() {} };
      return {
        elements: () => elements, createToken() {}, createPaymentMethod() {}, confirmCardPayment() {}, registerAppInfo() {}, _registerWrapper() {},
        confirmPayment: async () => (++tries === 1 ? { error: { message: "Your card was declined." } } : { paymentIntent: { id: "pi_standin", status: "succeeded" } }),
      };
    }, { version: "stand-in" });`,
  }));
}

for (const { label, viewport } of SIZES) {
  test(`request → owner's link → payment page (${label})`, async ({ browser }) => {
    const name = `E2E ${label} ${Date.now()}`;
    const customer = await newPage(browser, viewport);
    const owner = await newPage(browser, viewport);
    try {
      const id = await sendRequest(customer, name);

      // ── Owner ──
      await openAsOwner(owner, `/admin/custom-orders/${id}`);
      await expect(owner.getByRole("heading", { level: 1, name })).toBeVisible();
      await expectNoSidewaysScroll(owner);
      await createLink(owner, "85.50");
      const delivery = Number(await owner.getByLabel("Delivery price (€)").inputValue());
      const total = `€${(85.5 + delivery).toFixed(2)}`;
      await expect(owner.getByTestId("order-total")).toHaveText(total);
      // Tests have no email account, and the screen must say so rather than pretend.
      await expect(owner.getByText(/the email didn't send/)).toBeVisible();
      const whatsapp = new URL((await owner.getByRole("link", { name: "Send on WhatsApp" }).getAttribute("href"))!);
      expect(whatsapp.pathname).toBe("/353871234567");
      const { pay_token: token } = (await customOrderFor(name))!;
      for (const part of ["Chunky throw, Medium, Wine red", total, "3 to 4 weeks", `/pay/${token}`]) expect(whatsapp.searchParams.get("text")).toContain(part);

      // ── Customer opens the link ──
      await standInStripe(customer);
      const response = await customer.goto(`/pay/${token}`);
      const headers = response!.headers();
      expect(headers["referrer-policy"]).toBe("no-referrer");
      expect(headers["x-robots-tag"]).toContain("noindex");
      // The dev server always sends its own no-cache; production sends no-store.
      expect(headers["cache-control"]).toMatch(/no-store|no-cache/);
      // Nothing about the customer is in the page: anyone could open the link.
      const html = await customer.content();
      for (const secret of [name, "buyer@example.test", "871234567"]) expect(html).not.toContain(secret);

      await expect(customer.getByRole("heading", { level: 1, name: "Chunky throw, Medium, Wine red" })).toBeVisible();
      await expect(customer.getByTestId("pay-total")).toHaveText(total);
      await expect(customer.getByText("Delivery country: Ireland")).toBeVisible();
      await expectNoSidewaysScroll(customer);
      const payButton = customer.getByRole("button", { name: /^Pay / });
      await payButton.click();
      await expect(customer.getByText("First name is required.")).toBeVisible();
      await expect(customer.getByText("Please agree to the terms before you pay.")).toBeVisible();
      await fillDetails(customer);
      await customer.getByLabel("I agree to the custom order terms").check();

      // ── The owner changes the price while the page is open: the server refuses the old total ──
      await owner.getByLabel(/^Price/).fill("90");
      await owner.getByRole("button", { name: "Save changes" }).click();
      await expect(owner.getByText("Changes saved. The same link shows them.")).toBeVisible();
      const newTotal = `€${(90 + delivery).toFixed(2)}`;
      await payButton.click();
      await expect(customer.getByText(/This order has just been updated/)).toBeVisible({ timeout: 30_000 }); // first call compiles the route
      await expect(customer.getByTestId("pay-total")).toHaveText(newTotal);
      await expect(customer.getByLabel("Street Address")).toHaveValue("1 Test Street");
      expect((await customOrderFor(name))!.payment_intent_id).toBeNull();

      // ── Declined, then paid (stand-in for Stripe; the money rules have their own tests) ──
      await customer.route("**/api/pay/*/intent", (route) => route.fulfill({ json: { client_secret: "pi_standin_secret_x", payment_intent_id: "pi_standin" } }));
      await customer.route("**/api/payments/stripe/status**", (route) => route.fulfill({
        json: { status: "completed", order_id: id, total_amount_eur: 90 + delivery, charged_amount: 90 + delivery, currency: "EUR", payment_channel: "stripe_card" },
      }));
      await payButton.click();
      await expect(customer.getByText("Your card was declined.")).toBeVisible();
      await payButton.click();
      await expect(customer.getByRole("heading", { name: "Thank you, Test!" })).toBeVisible();
      await expect(customer.getByText(id.slice(0, 8).toUpperCase())).toBeVisible();

      // ── The link's other screens ──
      await patchCustomOrder(id, { link_expires_at: "2026-01-01T00:00:00Z" });
      await customer.goto(`/pay/${token}`);
      await expect(customer.getByRole("heading", { name: "This payment link has expired" })).toBeVisible();
      await owner.reload();
      await owner.getByRole("button", { name: /Extend for 7 days/ }).click();
      await expect(owner.getByText("The link now works for 7 more days.")).toBeVisible();
      await customer.reload();
      await expect(customer.getByTestId("pay-total")).toHaveText(newTotal);

      await owner.getByRole("button", { name: "Cancel this order" }).click();
      await owner.getByRole("button", { name: "Yes, cancel it" }).click();
      await expect(owner.getByText("Order cancelled.")).toBeVisible();
      await customer.reload();
      await expect(customer.getByRole("heading", { name: "This order was cancelled" })).toBeVisible();
      const refused = await customer.request.post(`/api/pay/${token}/intent`, {
        data: { ship: { firstName: "T", lastName: "B", email: "b@example.test", phone: "1", address: "1", city: "Cork", postcode: "T" }, expected_total_cents: 1, price_version: 3 },
      });
      expect(refused.status()).toBe(410);
    } finally {
      await deleteCustomOrderFor(name);
      await customer.context().close();
      await owner.context().close();
    }
  });
}

test("a wrong link says so, and the admin list works on a phone", async ({ browser }) => {
  const page = await newPage(browser, SIZES[0].viewport);
  const name = `E2E WhatsApp ${Date.now()}`;
  try {
    await page.goto("/pay/not-a-real-link");
    await expect(page.getByRole("heading", { name: "We can't find this order" })).toBeVisible();

    await openAsOwner(page, "/admin/custom-orders");
    await page.getByRole("button", { name: /Menu/ }).click();
    await page.locator("#admin-menu").getByRole("link", { name: "Orders", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Orders" })).toBeVisible();
    await expect(page.locator("#admin-menu")).toHaveCount(0);

    // An order that started on WhatsApp: no request, no email, pickup.
    await page.goto("/admin/custom-orders");
    await page.getByRole("link", { name: "New payment link" }).click();
    await page.getByLabel("Name").fill(name);
    await page.getByLabel("What you're making").fill("Baby blanket, cream");
    await page.getByLabel(/^Price/).fill("60");
    await page.getByRole("button", { name: "Pickup in Dublin (free)" }).click();
    await page.getByRole("button", { name: "1 to 2 weeks" }).click();
    await page.getByRole("button", { name: "Create link", exact: true }).click();
    await page.waitForURL(/\/admin\/custom-orders\/[0-9a-f-]{36}/);
    await expect(page.getByText("Link created.")).toBeVisible();
    // No number saved, so WhatsApp opens its contact list.
    expect(await page.getByRole("link", { name: "Send on WhatsApp" }).getAttribute("href")).toContain("https://wa.me/?text=");

    await page.goto("/admin/custom-orders?show=sent");
    await expect(page.getByRole("link", { name: new RegExp(name) })).toBeVisible();
    await expectNoSidewaysScroll(page);

    await page.goto(`/pay/${(await customOrderFor(name))!.pay_token}`);
    await expect(page.getByTestId("pay-total")).toHaveText("€60.00");
    await expect(page.getByLabel("First Name")).toBeVisible();
    await expect(page.getByLabel("Street Address")).toHaveCount(0);
  } finally {
    await deleteCustomOrderFor(name);
    await page.context().close();
  }
});

async function findCardFrame(page: Page): Promise<FrameLocator> {
  const frames = page.locator('iframe[title="Secure payment input frame"]');
  for (const deadline = Date.now() + 45_000; Date.now() < deadline; await page.waitForTimeout(500)) {
    for (let i = 0; i < (await frames.count()); i++) {
      const candidate = frames.nth(i).contentFrame();
      if (await candidate.getByLabel("Card number").count()) return candidate;
    }
  }
  throw new Error("Stripe's card form didn't appear");
}

test("real Stripe test cards: declined, then paid, then paid in the admin", async ({ browser }) => {
  test.skip(!(await stripeKeyWorks()), "STRIPE_SECRET_KEY in .env.test is not a working sk_test_ key.");
  const name = `E2E Stripe ${Date.now()}`;
  const customer = await newPage(browser, SIZES[0].viewport);
  const owner = await newPage(browser, SIZES[0].viewport);
  try {
    const id = await sendRequest(customer, name);
    await openAsOwner(owner, `/admin/custom-orders/${id}`);
    await createLink(owner, "85");
    await customer.goto(`/pay/${(await customOrderFor(name))!.pay_token}`);
    await fillDetails(customer);
    // The card form first: it moves the tick box down as it loads.
    const card = await findCardFrame(customer);
    await expect(card.getByLabel("Security code")).toBeVisible();
    await customer.getByLabel("I agree to the custom order terms").check();
    const payButton = customer.getByRole("button", { name: /^Pay / });
    await card.getByLabel("Card number").fill("4000000000000002");
    await card.getByLabel("Expiration date").fill("12/34");
    await card.getByLabel("Security code").fill("123");
    await payButton.click();
    await expect(customer.getByText(/declined/i).first()).toBeVisible({ timeout: 30_000 });
    const declined = (await customOrderFor(name))!.payment_intent_id;

    await card.getByLabel("Card number").fill("4242424242424242");
    await payButton.click();
    await expect(customer.getByRole("heading", { name: "Thank you, Test!" })).toBeVisible({ timeout: 45_000 });
    expect(await customOrderFor(name)).toMatchObject({ status: "paid", payment_intent_id: declined });
    await owner.reload();
    await expect(owner.getByText(/^Paid €/)).toBeVisible();
  } finally {
    await deleteCustomOrderFor(name);
    await customer.context().close();
    await owner.context().close();
  }
});

test("real Stripe test cards: half now, the owner asks for the rest, then paid in full", async ({ browser }) => {
  test.skip(!(await stripeKeyWorks()), "STRIPE_SECRET_KEY in .env.test is not a working sk_test_ key.");
  test.setTimeout(180_000);
  const name = `E2E Half ${Date.now()}`;
  const customer = await newPage(browser, SIZES[0].viewport);
  const owner = await newPage(browser, SIZES[0].viewport);
  const payWith = async (number: string) => {
    const card = await findCardFrame(customer);
    await expect(card.getByLabel("Security code")).toBeVisible();
    await customer.getByLabel("I agree to the custom order terms").check();
    await card.getByLabel("Card number").fill(number);
    await card.getByLabel("Expiration date").fill("12/34");
    await card.getByLabel("Security code").fill("123");
    await customer.getByRole("button", { name: /^Pay / }).click();
    return card;
  };
  try {
    const id = await sendRequest(customer, name);
    await openAsOwner(owner, `/admin/custom-orders/${id}`);
    await expect(owner.getByLabel("Let the customer pay in two parts")).toBeChecked();
    await createLink(owner, "85");
    const link = `/pay/${(await customOrderFor(name))!.pay_token}`;
    const total = Number((await owner.getByTestId("order-total").innerText()).replace("€", ""));
    const rest = `€${(total - 42.5).toFixed(2)}`;

    // Full is chosen first and declined; then they switch to half on the same page.
    await customer.goto(link);
    await fillDetails(customer);
    await expect(customer.getByRole("radio", { name: /Pay in full/ })).toBeChecked();
    const card = await payWith("4000000000000002");
    await expect(customer.getByText(/declined/i).first()).toBeVisible({ timeout: 30_000 });
    await customer.getByRole("radio", { name: /Pay half now/ }).click();
    await expect(customer.getByRole("radio", { name: /Pay half now/ })).toBeChecked();
    await expect(customer.getByRole("button", { name: /^Pay €42\.50/ })).toBeVisible();
    await card.getByLabel("Card number").fill("4242424242424242");
    await customer.getByRole("button", { name: /^Pay / }).click();
    await expect(customer.getByRole("heading", { name: "Thank you, Test!" })).toBeVisible({ timeout: 45_000 });
    await expect(customer.getByText(`${rest} left to pay`)).toBeVisible();
    expect((await customOrderFor(name))!.status).toBe("half_paid");

    // Nothing to pay on the link until the owner asks.
    await customer.goto(link);
    await expect(customer.getByRole("heading", { name: "Your first half is paid" })).toBeVisible();
    await owner.goto("/admin/orders");
    await expect(owner.getByRole("link", { name: `Half paid, ${rest} left` }).first()).toBeVisible();
    await owner.goto(`/admin/custom-orders/${id}`);
    await expect(owner.getByTestId("left-to-pay")).toHaveText(rest);
    await owner.getByRole("button", { name: /^Ready: ask for the rest/ }).click();
    await expect(owner.getByRole("link", { name: "Send on WhatsApp" })).toBeVisible({ timeout: 30_000 });
    await expectNoSidewaysScroll(owner);

    // The rest: no address asked for, and none shown.
    await customer.reload();
    await expect(customer.getByTestId("pay-left")).toHaveText(rest);
    await expect(customer.getByLabel("Street Address")).toHaveCount(0);
    expect(await customer.content()).not.toContain("1 Test Street");
    await expectNoSidewaysScroll(customer);
    await payWith("4242424242424242");
    await expect(customer.getByRole("heading", { name: "Thank you, you're all paid!" })).toBeVisible({ timeout: 45_000 });
    expect((await customOrderFor(name))!.status).toBe("paid");
    await owner.reload();
    await expect(owner.getByText(`Paid €${total.toFixed(2)}`)).toBeVisible();
  } finally {
    await deleteCustomOrderFor(name);
    await customer.context().close();
    await owner.context().close();
  }
});
