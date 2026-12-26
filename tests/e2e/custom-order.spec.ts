import { test, expect, type Page } from "@playwright/test";

/**
 * Custom orders (chosen design F1–F4, E). Runs against the TEST project only
 * (playwright.config.ts guards that). Nothing is submitted for real:
 * POST /api/custom-order-request is answered in the browser, and the payment
 * step can't charge (card payment for custom pieces isn't open yet).
 */

const PHONE = { width: 390, height: 844 };

async function skipIntro(page: Page) {
  await page.addInitScript(() => {
    try { localStorage.setItem("cozi_intro_v1", "1"); } catch {}
  });
}

test.beforeEach(async ({ page }) => {
  await skipIntro(page);
});

test("phone homepage: the 'Have it made for you' tag fills in the piece's custom order", async ({ page }) => {
  await page.setViewportSize(PHONE);
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "Have it made for you" })).toBeVisible();
  await expect(page.locator("#home-hero-heading")).toBeHidden();
  await expect(page.getByRole("navigation", { name: "Shop or made for you" }).getByRole("link", { name: "Made for you" })).toHaveAttribute("href", "/custom-order");

  // Owner (2026-12-26): "Made for you" and "The bespoke process" are desktop only.
  await expect(page.locator("#made-for-you")).toBeHidden();
  await expect(page.getByRole("heading", { name: "The bespoke process" })).toBeHidden();

  // The sentence: piece, colour, who, when. One list open at a time.
  await expect(page.getByRole("combobox", { name: "I'd like a" })).toContainText("Chunky throw");
  await page.getByRole("combobox", { name: "in" }).click();
  await page.getByRole("option", { name: "navy" }).click();
  await page.getByRole("combobox", { name: "for" }).click();
  await page.getByRole("option", { name: "a gift" }).click();
  await page.getByRole("combobox", { name: "and I need it" }).click();
  await page.getByRole("option", { name: "sooner" }).click();

  await page.getByRole("link", { name: "Ask for this piece" }).click();
  await page.waitForURL(/\/custom-order\/chunky-throw$/);
  await expect(page.getByLabel("Your colours")).toHaveValue("navy");
  await expect(page.getByRole("button", { name: "Sooner" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "A gift" })).toHaveAttribute("aria-pressed", "true");
});

test("phone homepage tag: 'Something else' carries who it's for into 'Your idea'", async ({ page }) => {
  await page.setViewportSize(PHONE);
  await page.goto("/");
  await page.getByRole("combobox", { name: "I'd like a" }).click();
  await page.getByRole("option", { name: "Something else" }).click();
  await page.getByRole("combobox", { name: "for" }).click();
  await page.getByRole("option", { name: "a new baby" }).click();
  await page.getByRole("link", { name: "Ask for this piece" }).click();
  await page.waitForURL(/\/custom-order\/something-else$/);
  await expect(page.getByLabel("Your idea")).toHaveValue("It's for a new baby.");
  await expect(page.getByLabel("Your colours")).toHaveValue("wine red");
});

test("custom order page: the tabs filter the pieces", async ({ page }) => {
  await page.setViewportSize(PHONE);
  await page.goto("/custom-order");
  const grid = page.locator("#custom-pieces");
  await expect(grid.getByRole("link", { name: "Chunky throw" })).toBeVisible();

  await grid.getByRole("button", { name: "Baskets" }).click();
  await expect(grid.getByRole("button", { name: "Baskets" })).toHaveAttribute("aria-pressed", "true");
  await expect(grid.getByRole("link", { name: "Chunky throw" })).toHaveCount(0);
  await expect(grid.getByRole("link", { name: "Moses basket" })).toBeVisible();
});

test("desktop homepage: same sections side by side, plus the custom order sections", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: /Your piece,\s*your colours/ })).toBeVisible();
  await expect(page.locator("#custom-tag-heading")).toBeHidden();
  const buttons = page.getByRole("link", { name: "Make custom order", exact: true });
  await expect(buttons).toHaveCount(2);
  for (const b of await buttons.all()) await expect(b).toHaveAttribute("href", "/custom-order");

  await expect(page.getByRole("heading", { name: "The bespoke process" })).toBeVisible();
  await expect(page.getByText("Choose your piece, preferred colours and desired date.")).toBeVisible();
  await expect(page.getByText("Your piece is thoughtfully handcrafted in Ireland.")).toBeVisible();
  const madeForYou = page.locator("#made-for-you");
  await expect(madeForYou.getByRole("link", { name: "Chunky throw" })).toHaveAttribute("href", "/custom-order/chunky-throw");
  await expect(madeForYou.getByRole("link", { name: /Something else in mind/ })).toHaveAttribute("href", "/custom-order/something-else");
  await expect(page.locator("#newsletter")).toBeAttached();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBe(0);
});

test("a piece: validation, going back keeps what was typed, Dublin pickup rule, no €0.00", async ({ page }) => {
  await page.setViewportSize(PHONE);
  await page.goto("/custom-order/chunky-throw");
  await expect(page.getByRole("heading", { level: 1, name: "Chunky throw" })).toBeVisible();
  await expect(page.getByText("1 of 3")).toBeVisible();

  // Nothing chosen: both errors show.
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.getByText("Choose a size.")).toBeVisible();
  await expect(page.getByText("Tell us your colours.")).toBeVisible();

  await page.getByRole("button", { name: "Medium" }).click();
  await page.getByLabel("Your colours").fill("Wine red and cream");
  await page.getByRole("button", { name: "In a month" }).click();
  await page.getByRole("button", { name: "Next", exact: true }).click();

  // F3: delivery, with the checkout's fields.
  await expect(page.getByRole("heading", { level: 1, name: "Delivery" })).toBeVisible();
  await expect(page).toHaveURL(/step=delivery/);
  const pickup = page.getByRole("button", { name: "Pick up in Dublin" });
  await expect(pickup).toHaveAttribute("aria-disabled", "true");

  await page.getByLabel("First Name").fill("Test");
  await page.getByLabel("Last Name").fill("Customer");
  await page.getByLabel("Email Address").fill("test@example.com");
  await page.getByLabel("Phone (for delivery updates)").fill("+353870000000");
  await page.getByLabel("Street Address").fill("1 Test Street");
  await page.getByLabel("City / Town").fill("Cork");
  await page.getByLabel("Eircode or postcode").fill("T12 AB34");
  await expect(pickup).toHaveAttribute("aria-disabled", "true");

  // A Dublin address unlocks pickup, and the address stays on screen.
  await page.getByLabel("City / Town").fill("Dublin");
  await page.getByLabel("Eircode or postcode").fill("D02 AF30");
  await expect(pickup).toHaveAttribute("aria-disabled", "false");
  await pickup.click();
  await expect(pickup).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByLabel("Street Address")).toBeVisible();

  // Browser Back returns to F2 with everything kept.
  await page.goBack();
  await expect(page.getByRole("heading", { level: 1, name: "Chunky throw" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Medium" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByLabel("Your colours")).toHaveValue("Wine red and cream");
  await expect(page.getByRole("button", { name: "In a month" })).toHaveAttribute("aria-pressed", "true");

  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.getByLabel("Street Address")).toHaveValue("1 Test Street");
  await page.getByRole("button", { name: "Next", exact: true }).click();

  // F4: unticked terms, no charge possible, never €0.00.
  await expect(page.getByRole("heading", { level: 1, name: "Payment" })).toBeVisible();
  await expect(page.getByText("3 of 3")).toBeVisible();
  await expect(page.getByRole("checkbox", { name: /I agree to the terms and conditions/ })).not.toBeChecked();
  await expect(page.getByRole("button", { name: "Pay" })).toBeDisabled();
  await expect(page.getByText("Dublin pickup")).toBeVisible();
  await expect(page.locator("body")).not.toContainText(/[€£$₦]\s?0[.,]00/);
});

test("Something else: email is required and the request goes to custom-order-request", async ({ page }) => {
  await page.setViewportSize(PHONE);
  const sent: Record<string, string>[] = [];
  await page.route("**/api/custom-order-request", async (route) => {
    sent.push(route.request().postDataJSON());
    await route.fulfill({ json: { ok: true } });
  });

  await page.goto("/custom-order/something-else");
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.getByText("Tell us what you have in mind so we can help.")).toBeVisible();
  await page.getByLabel("Your idea").fill("A cushion for my sofa, about 45cm");
  await page.getByLabel("Your colours").fill("Sage green");
  await page.getByRole("button", { name: "Next", exact: true }).click();

  await expect(page.getByRole("heading", { level: 1, name: "Your details" })).toBeVisible();
  await expect(page.getByText("2 of 2")).toBeVisible();
  await page.getByLabel("Your name").fill("Sarah");
  await page.getByRole("button", { name: "Send request" }).click();
  await expect(page.getByText("Enter your email, so we can send your price.")).toBeVisible();
  expect(sent).toHaveLength(0);

  await page.getByLabel("Email").fill("sarah@example.com");
  await page.getByRole("button", { name: "Send request" }).click();
  await expect(page.getByRole("heading", { name: "Thank you, Sarah." })).toBeVisible();
  expect(sent).toHaveLength(1);
  expect(sent[0].contact).toBe("sarah@example.com");
  expect(sent[0].category).toBe("Something else");
  expect(sent[0].description).toContain("A cushion for my sofa");
  expect(sent[0].description).toContain("Sage green");
});

test("an unknown piece is a 404", async ({ page }) => {
  const res = await page.goto("/custom-order/not-a-piece");
  expect(res?.status()).toBe(404);
});
