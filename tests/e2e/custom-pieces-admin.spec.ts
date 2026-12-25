import { test, expect } from "@playwright/test";
import { config as loadEnv } from "dotenv";
import path from "path";
import { testCustomer } from "./fixtures/testData";

/**
 * /admin/custom-pieces (migration 023): add a piece, see it on the site, edit
 * it, delete it. Runs against the TEST Supabase project only
 * (playwright.config.ts guards that). The piece it adds is deleted at the end.
 * No photo upload (that would go to Cloudinary).
 *
 * Requires in .env.test: E2E_ADMIN_EMAIL = the email of TEST_CHECKOUT_USER_ID.
 * Skips when migration 023 isn't applied to the test project.
 */

const { parsed } = loadEnv({ path: path.resolve(__dirname, "../../.env.test") });
const ADMIN_EMAIL = parsed?.E2E_ADMIN_EMAIL?.trim().toLowerCase();

test.skip(!ADMIN_EMAIL, "Set E2E_ADMIN_EMAIL in .env.test to run the admin custom pieces test.");

test("add → shows on the site → edit → delete", async ({ page }) => {
  test.setTimeout(120_000);
  const customer = await testCustomer();
  const name = `E2E piece ${Date.now()}`;
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  await page.addInitScript(() => {
    try { localStorage.setItem("cozi_intro_v1", "1"); } catch {}
  });

  await page.goto("/auth/login?next=/admin/custom-pieces");
  await page.locator("#email").fill(customer.email);
  await page.locator("#password").fill(customer.password);
  await page.locator("button[type='submit']").click();
  await page.waitForURL((u) => u.pathname === "/admin/custom-pieces", { timeout: 30_000 });
  await expect(page.getByRole("heading", { name: "Custom pieces" })).toBeVisible();
  if (await page.getByText("isn't set up yet").isVisible()) {
    test.skip(true, "Migration 023 isn't applied to the test project.");
  }

  // The seeded pieces are listed.
  await expect(page.getByText("/custom-order/chunky-throw")).toBeVisible();

  try {
    // Add: no photo, so no description is needed.
    await page.getByRole("link", { name: "Add piece" }).click();
    await page.locator("#cp-name").fill(name);
    await page.locator("#cp-tab").selectOption("Bags");
    await page.locator("#cp-order").fill("9000");
    await page.getByRole("button", { name: "Add piece" }).click();
    await page.waitForURL((u) => u.pathname === "/admin/custom-pieces");
    await expect(page.getByText(`/custom-order/${slug}`)).toBeVisible();

    // It's on /custom-order (under Bags) and its own page opens.
    await page.goto("/custom-order");
    await page.getByRole("button", { name: "Bags", exact: true }).click();
    await expect(page.getByRole("link", { name })).toBeVisible();
    const res = await page.goto(`/custom-order/${slug}`);
    expect(res?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();

    // Edit: rename and move to Baskets. The link stays the same.
    await page.goto(`/admin/custom-pieces/${slug}/edit`);
    await page.locator("#cp-name").fill(`${name} edited`);
    await page.locator("#cp-tab").selectOption("Baskets");
    await page.getByRole("button", { name: "Save changes" }).click();
    await page.waitForURL((u) => u.pathname === "/admin/custom-pieces");
    await expect(page.getByText(`${name} edited`)).toBeVisible();
    await page.goto("/custom-order");
    await page.getByRole("button", { name: "Baskets", exact: true }).click();
    await expect(page.getByRole("link", { name: `${name} edited` })).toBeVisible();

    // A photo without a description is refused by the server.
    const refused = await page.request.patch(`/api/admin/custom-pieces/${slug}`, {
      data: { name, tab: "Bags", image: "/images/tbk1.JPG", image_alt: "", display_order: 9000 },
    });
    expect(refused.status()).toBe(400);
  } finally {
    // Delete (also cleans up if a step above failed).
    await page.goto("/admin/custom-pieces");
    const row = page.getByRole("row").filter({ hasText: `/custom-order/${slug}` });
    if (await row.count()) {
      page.once("dialog", (d) => d.accept());
      await row.getByRole("button", { name: "Delete" }).click();
      await expect(page.getByText(`/custom-order/${slug}`)).toHaveCount(0);
    }
  }

  // Gone from the site: its page is a 404.
  const gone = await page.goto(`/custom-order/${slug}`);
  expect(gone?.status()).toBe(404);
});
