import { test, expect } from "@playwright/test";
import { config as loadEnv } from "dotenv";
import path from "path";
import { addTestSubscriber, removeTestSubscriber, testCustomer } from "./fixtures/testData";

/**
 * Admin → Subscribers: a new confirmed subscriber shows in the badge and on the
 * dashboard; opening the page clears both, and the "New" label stays.
 *
 * TEST Supabase project only (playwright.config.ts and testData.ts guard that).
 * Adds one made-up subscriber and removes it again. Nothing is emailed.
 *
 * Requires in .env.test: E2E_ADMIN_EMAIL = the email of TEST_CHECKOUT_USER_ID.
 */

const { parsed } = loadEnv({ path: path.resolve(__dirname, "../../.env.test") });
const EMAIL = "e2e-new-subscriber-with-a-very-long-address-that-has-to-wrap@example.com";

test.skip(!parsed?.E2E_ADMIN_EMAIL, "Set E2E_ADMIN_EMAIL in .env.test to run the subscribers test.");
test.afterEach(() => removeTestSubscriber(EMAIL));

test("a new subscriber: badge and message, cleared by opening the page, label stays", async ({ page, context, baseURL }) => {
  // Last looked a moment ago, so only the subscriber added here is new.
  await context.addCookies([
    { name: "cozi_subscribers_seen", value: String(Date.now() - 5_000), domain: new URL(baseURL!).hostname, path: "/admin" },
  ]);
  await addTestSubscriber(EMAIL);

  const customer = await testCustomer();
  await page.goto("/auth/login?next=/admin");
  await page.locator("#email").fill(customer.email);
  await page.locator("#password").fill(customer.password);
  await page.locator("button[type='submit']").click();
  await page.waitForURL((u) => u.pathname === "/admin", { timeout: 30_000 });

  const message = page.getByRole("region", { name: "New subscribers" });
  await expect(message.getByRole("heading", { name: "1 new subscriber since you last looked" })).toBeVisible();
  await expect(message.getByText(EMAIL)).toBeVisible();
  const menu = page.getByRole("navigation");
  await expect(menu.getByRole("link", { name: /^Subscribers\s*1 new$/ })).toBeVisible();

  // The phone's closed Menu button counts them too.
  await page.setViewportSize({ width: 320, height: 800 });
  await expect(page.getByRole("button", { name: /^Menu .*waiting, 1 new subscriber$/ })).toBeVisible();
  await page.setViewportSize({ width: 1280, height: 900 });

  await menu.getByRole("link", { name: /^Subscribers/ }).click();
  await page.waitForURL((u) => u.pathname === "/admin/subscribers", { timeout: 30_000 }); // first compile
  await expect(page.getByRole("heading", { level: 1, name: "Subscribers" })).toBeVisible();
  const person = page.getByRole("list", { name: "Subscribers" }).getByRole("listitem").filter({ hasText: EMAIL });
  await expect(person.getByText("New", { exact: true })).toBeVisible();
  await expect(menu.getByRole("link", { name: "Subscribers", exact: true })).toBeVisible();

  // Checking again (as when the tab comes back into view) and filtering must
  // not take the label away, or bring the badge back.
  const checked = page.waitForResponse((r) => r.url().includes("/api/admin/subscribers/new") && r.request().method() === "GET");
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  expect(await (await checked).json()).toEqual({ count: 0, latest: [] });
  await page.getByRole("button", { name: "Confirmed" }).click();
  await expect(person.getByText("New", { exact: true })).toBeVisible();
  await expect(menu.getByRole("link", { name: "Subscribers", exact: true })).toBeVisible();

  // No sideways scrolling on a small phone, with a long address.
  await page.setViewportSize({ width: 320, height: 800 });
  await expect(person).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  await page.setViewportSize({ width: 1280, height: 900 });

  await menu.getByRole("link", { name: "Dashboard" }).click();
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  await expect(message).toHaveCount(0);

  // The cookie remembers it: the next visit has nothing new.
  await page.reload();
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  await expect(message).toHaveCount(0);
});
