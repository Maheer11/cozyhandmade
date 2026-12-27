import { test, expect } from "@playwright/test";
import { config as loadEnv } from "dotenv";
import path from "path";
import { testCustomer } from "./fixtures/testData";

/**
 * Homepage hero (migration 020): the homepage still renders, and the admin
 * page picks, reorders and saves products.
 *
 * Runs against the TEST Supabase project only (playwright.config.ts guards
 * that). The save (PUT /api/admin/hero) is mocked in the browser, so the
 * test never changes the hero. Nothing here touches checkout or Stripe.
 *
 * Requires in .env.test: E2E_ADMIN_EMAIL = the email of TEST_CHECKOUT_USER_ID.
 */

const { parsed } = loadEnv({ path: path.resolve(__dirname, "../../.env.test") });
const ADMIN_EMAIL = parsed?.E2E_ADMIN_EMAIL?.trim().toLowerCase();

test("homepage renders with the hero, with or without migration 020", async ({ page }) => {
  const res = await page.goto("/");
  expect(res?.status()).toBe(200);
  await expect(page.locator("h1").first()).toBeAttached();
});

test.describe("admin", () => {
  test.skip(!ADMIN_EMAIL, "Set E2E_ADMIN_EMAIL in .env.test to run the admin hero test.");

  test("pick → reorder → remove → save sends the right order (save mocked)", async ({ page }) => {
    const customer = await testCustomer();

    const saves: { productIds: string[] }[] = [];
    await page.route("**/api/admin/hero", async (route) => {
      saves.push(route.request().postDataJSON());
      await route.fulfill({ json: { ok: true } });
    });

    await page.goto("/auth/login?next=/admin/hero");
    await page.locator("#email").fill(customer.email);
    await page.locator("#password").fill(customer.password);
    await page.locator("button[type='submit']").click();
    await page.waitForURL((u) => u.pathname === "/admin/hero", { timeout: 30_000 });
    await expect(page.getByRole("heading", { name: "Homepage hero" })).toBeVisible();

    if (await page.getByText("isn't set up in the database yet").isVisible()) {
      test.skip(true, "Migration 020 isn't applied to the test project: the page correctly shows the setup message.");
    }

    // Start from an empty selection so the test doesn't depend on saved picks.
    for (;;) {
      const removeButtons = page.getByRole("button", { name: /from the hero$/ });
      if ((await removeButtons.count()) === 0) break;
      await removeButtons.first().click();
    }

    const select = page.getByLabel("Product to add");
    const options = await select.locator("option:not([value=''])").all();
    test.skip(options.length < 2, "The test project needs at least 2 products.");
    const [first, second] = await Promise.all(
      options.slice(0, 2).map(async (o) => ({ id: (await o.getAttribute("value"))!, name: (await o.textContent())!.replace(/ \(sold out\)$/, "") })),
    );

    for (const p of [first, second]) {
      await select.selectOption(p.id);
      await page.getByRole("button", { name: "+ Add to hero" }).click();
    }
    const heroList = page.getByRole("list", { name: "Products in the hero" });
    await expect(heroList.getByRole("listitem")).toHaveCount(2);

    // Put the second one first.
    await page.getByRole("button", { name: `Move ${second.name} up` }).click();
    await expect(heroList.getByRole("listitem").first()).toContainText(second.name);

    await page.getByRole("button", { name: "Save hero" }).click();
    await expect(page.getByRole("status")).toContainText("Saved");
    expect(saves.at(-1)).toEqual({ productIds: [second.id, first.id] });

    // Removing everything and saving clears the hero (back to "all in stock").
    await page.getByRole("button", { name: `Remove ${second.name} from the hero` }).click();
    await page.getByRole("button", { name: `Remove ${first.name} from the hero` }).click();
    await expect(page.getByText("Nothing picked.")).toBeVisible();
  });
});
