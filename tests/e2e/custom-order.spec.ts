import { test, expect, type Page } from "@playwright/test";

/**
 * Custom orders (chosen design F1–F4, E). Runs against the TEST project only
 * (playwright.config.ts guards that). Nothing is submitted for real:
 * POST /api/custom-order-request is answered in the browser. From request to
 * payment, with a real database: custom-order-payment.spec.ts.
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

/** The homepage tag loads closed: a tap unfolds the form. */
async function openTag(page: Page) {
  await page.getByRole("button", { name: "Make custom order" }).click();
  await expect(page.getByLabel(/I'd like a/)).toBeVisible();
}

/** Fills the (open) homepage tag and opens the request page. */
async function askForThrow(page: Page) {
  await page.getByLabel(/I'd like a/).fill("Chunky throw");
  await page.getByLabel(/Colours/).fill("wine red & ivory");
  await page.getByRole("button", { name: "Yes", exact: true }).click();
  await page.getByRole("link", { name: "Ask for this piece" }).click();
  await page.waitForURL(/\/custom-order\/request$/);
}

test("phone homepage: the 'Have it made for you' tag is typed, and says what's missing", async ({ page }) => {
  await page.setViewportSize(PHONE);
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "Have it made for you" })).toBeVisible();
  await expect(page.locator("#home-hero-heading")).toBeHidden();
  await expect(page.getByRole("navigation", { name: "Shop or made for you" }).getByRole("link", { name: "Made for you" })).toHaveAttribute("href", "/custom-order");

  // Owner (2026-12-26): no "Made for you" or "The bespoke process" sections.
  await expect(page.locator("#made-for-you")).toBeHidden();
  await expect(page.getByRole("heading", { name: "The bespoke process" })).toBeHidden();

  // Nothing to pick from: every line is typed.
  await expect(page.getByRole("combobox")).toHaveCount(0);

  await openTag(page);
  await page.getByRole("link", { name: "Ask for this piece" }).click();
  await expect(page.getByText("Tell us what you'd like us to make.")).toBeVisible();
  await expect(page.getByText("Tell us your colours.")).toBeVisible();
  await expect(page.getByLabel(/I'd like a/)).toBeFocused();
  await expect(page).toHaveURL(/\/$/);

  await askForThrow(page);
  const main = page.locator("main");
  await expect(main.getByText("Chunky throw")).toBeVisible();
  await expect(main.getByText("wine red & ivory")).toBeVisible();
  await expect(main.getByText("We'll suggest one")).toBeVisible();
  await expect(main.getByText("Any time")).toBeVisible();

  // Going back keeps what was typed.
  await page.goBack();
  // ...and shows the tag already open.
  await expect(page.getByLabel(/I'd like a/)).toBeVisible();
  await expect(page.getByLabel(/I'd like a/)).toHaveValue("Chunky throw");
  await expect(page.getByRole("button", { name: "Yes", exact: true })).toHaveAttribute("aria-pressed", "true");
});

test("homepage tag: loads closed, opens on a tap, and closing keeps what was typed", async ({ page }) => {
  await page.setViewportSize(PHONE);
  // Closed in the server's HTML too, so the open form never flashes.
  const html = await (await page.request.get("/")).text();
  expect(html).toMatch(/<section[^>]*data-open="false"/);

  await page.goto("/");
  const make = page.getByRole("button", { name: "Make custom order" });
  const close = page.getByRole("button", { name: "Close the custom order form" });
  const piece = page.getByLabel(/I'd like a/);
  await expect(page.getByRole("heading", { level: 1, name: "Have it made for you" })).toBeVisible();
  await expect(make).toBeVisible();
  await expect(make).toHaveAttribute("aria-expanded", "false");
  await expect(piece).toBeHidden();
  await expect(page.getByRole("link", { name: "Ask for this piece" })).toBeHidden();
  await expect(close).toBeHidden();

  await make.click();
  await expect(piece).toBeVisible();
  await expect(make).toBeHidden();
  // Focus goes to the form area, not a text box (no phone keyboard).
  await expect(page.getByRole("group", { name: "Have it made for you" })).toBeFocused();

  await piece.fill("Moses basket");
  await close.click();
  await expect(piece).toBeHidden();
  await expect(make).toBeFocused();
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  await make.click();
  await expect(piece).toBeVisible();
  await expect(piece).toHaveValue("Moses basket");
});

test("homepage tag: error messages show in full", async ({ page }) => {
  await page.setViewportSize(PHONE);
  await page.goto("/");
  await openTag(page);
  await page.getByRole("link", { name: "Ask for this piece" }).click();
  // Let the unfolding finish, then nothing may stick out of the tag.
  await page.waitForTimeout(900);
  const form = (await page.getByRole("group", { name: "Have it made for you" }).boundingBox())!;
  const section = (await page.locator("section.cozi-tag").boundingBox())!;
  const parts = [
    page.getByText("Tell us what you'd like us to make."),
    page.getByText("Tell us your colours."),
    page.getByText(/^Nothing to pay now/),
  ];
  for (const part of parts) {
    await expect(part).toBeVisible();
    const box = (await part.boundingBox())!;
    expect(box.height).toBeGreaterThan(15);
    expect(box.y).toBeGreaterThanOrEqual(form.y);
    expect(box.y + box.height).toBeLessThanOrEqual(form.y + form.height);
    expect(box.x).toBeGreaterThanOrEqual(form.x);
    expect(box.x + box.width).toBeLessThanOrEqual(form.x + form.width);
  }
  expect(form.y + form.height).toBeLessThan(section.y + section.height);
});

for (const width of [320, 390, 768]) {
  test(`homepage tag: no sideways scrolling at ${width}px, open or closed`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/");
    const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    await expect(page.getByRole("button", { name: "Make custom order" })).toBeVisible();
    expect(await overflow()).toBe(0);
    await openTag(page);
    await page.waitForTimeout(900);
    expect(await overflow()).toBe(0);
  });
}

test("homepage tag with reduced motion: usable straight after the tap, no sway", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize(PHONE);
  await page.goto("/");
  // Read in the same turn as the tap, with no waiting for any movement.
  const state = await page.getByRole("button", { name: "Make custom order" }).evaluate(async (button: HTMLButtonElement) => {
    const tag = button.closest("section")!;
    const sway = getComputedStyle(tag.querySelector(".cozi-tag__hang")!).animationName;
    button.click();
    await new Promise((done) => setTimeout(done, 0));
    const lines = [...tag.querySelectorAll(".cozi-tag__line")].map((el) => getComputedStyle(el).opacity);
    return { sway, lines, moving: tag.getAnimations({ subtree: true }).length, width: tag.querySelector(".cozi-tag__card")!.clientWidth };
  });
  expect(state).toEqual({ sway: "none", lines: Array(7).fill("1"), moving: 0, width: 358 });
  await page.getByLabel(/I'd like a/).fill("Chunky throw");
});

test("homepage tag: Tab never reaches the form while it's closed", async ({ page }) => {
  await page.setViewportSize(PHONE);
  await page.goto("/");
  const make = page.getByRole("button", { name: "Make custom order" });
  await expect(make).toBeVisible();
  let reachedButton = false;
  for (let i = 0; i < 60; i++) {
    await page.keyboard.press("Tab");
    const at = await page.evaluate(() => {
      const el = document.activeElement;
      return { inForm: !!el?.closest(".cozi-tag__fold--form, .cozi-tag__close"), onButton: !!el?.closest(".cozi-tag__fold--intro"), pastTag: !!el?.closest("#newsletter") };
    });
    expect(at.inForm).toBe(false);
    reachedButton ||= at.onButton;
    if (at.pastTag) break;
  }
  expect(reachedButton).toBe(true);
});

/** Answers the request API in the browser and collects what was sent. */
async function captureRequests(page: Page): Promise<Record<string, string>[]> {
  const sent: Record<string, string>[] = [];
  await page.route("**/api/custom-order-request", async (route) => {
    sent.push(route.request().postDataJSON());
    await route.fulfill({ json: { ok: true, reference: "AB12CD34" } });
  });
  return sent;
}

/** The sent screen: the reference, and WhatsApp with the request filled in. */
async function expectSent(page: Page, name: string, parts: string[]) {
  await expect(page.getByRole("heading", { name: `Thank you, ${name}.` })).toBeVisible();
  await expect(page.getByText("AB12CD34")).toBeVisible();
  const href = await page.getByRole("link", { name: "Chat on WhatsApp", exact: true }).getAttribute("href");
  const message = new URL(href!).searchParams.get("text")!;
  for (const part of ["AB12CD34", ...parts]) expect(message).toContain(part);
}

test("request page: receipt without a photo, edit in place, then send once", async ({ page }) => {
  await page.setViewportSize(PHONE);
  const sent = await captureRequests(page);

  await page.goto("/");
  await openTag(page);
  await askForThrow(page);
  await expect(page.getByRole("heading", { name: "Custom order request" })).toBeVisible();
  // The floating chat bubble would cover the fields.
  await expect(page.getByRole("link", { name: "Chat with us on WhatsApp" })).toHaveCount(0);
  // No product photo.
  await expect(page.locator('main img[src*="cloudinary"], main img[src*="/images/"], main img[src*="_next/image"]')).toHaveCount(0);

  await page.getByRole("button", { name: "Edit request" }).click();
  await page.getByLabel(/^Size/).fill("130 x 170 cm");
  await page.getByRole("button", { name: "Done" }).click();
  await expect(page.getByText("130 x 170 cm")).toBeVisible();

  const send = page.getByRole("button", { name: "Send request" });
  await send.click();
  await expect(page.getByText("Tell us your name.")).toBeVisible();
  await expect(page.getByText("Enter your email, so we can send your price.")).toBeVisible();
  await expect(page.getByLabel("Your name")).toBeFocused();
  expect(sent).toHaveLength(0);

  await page.getByLabel("Your name").fill("Sarah");
  await page.getByLabel("Email").fill("sarah@example.com");
  await page.getByLabel(/WhatsApp number/).fill("12");
  await send.click();
  await expect(page.getByText(/Check the number, with its country code/)).toBeVisible();
  await page.getByLabel(/WhatsApp number/).fill("087 123 4567");
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBe(0);
  await send.click();

  await expectSent(page, "Sarah", ["Chunky throw", "wine red & ivory", "130 x 170 cm", "A gift"]);
  expect(sent).toHaveLength(1);
  expect(sent[0]).toMatchObject({ name: "Sarah", email: "sarah@example.com", whatsapp: "087 123 4567", country: "IE", pieceName: "Chunky throw", size: "130 x 170 cm", forWhom: "A gift" });
  // Sent, so the homepage tag starts closed and empty again.
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Make custom order" })).toBeVisible();
  await expect(page.getByLabel(/I'd like a/)).toBeHidden();
  await expect(page.getByLabel(/I'd like a/)).toHaveValue("");
});

test("a request that fails to send keeps everything typed", async ({ page }) => {
  await page.route("**/api/custom-order-request", (route) => route.fulfill({ status: 500, json: { error: "x" } }));
  await page.setViewportSize(PHONE);
  await page.goto("/");
  await openTag(page);
  await askForThrow(page);
  await page.getByLabel("Your name").fill("Sarah");
  await page.getByLabel("Email").fill("sarah@example.com");
  await page.getByRole("button", { name: "Send request" }).click();
  await expect(page.getByText("We couldn't send your request. Please try again.")).toBeVisible();
  await expect(page.getByLabel("Your name")).toHaveValue("Sarah");
});

test("request page opened with nothing typed offers a way to start", async ({ page }) => {
  await page.goto("/custom-order/request");
  await expect(page.getByText(/There's nothing here yet/)).toBeVisible();
  await expect(page.getByRole("link", { name: "Start a request" })).toHaveAttribute("href", "/");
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

test("desktop: the same flow as the phone, laid out for a wide screen", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  await expect(page.getByRole("heading", { level: 1, name: "Have it made for you" })).toBeVisible();
  const categories = page.getByRole("navigation", { name: "Shop by category" });
  await expect(categories.getByRole("link", { name: "Shop all" })).toHaveAttribute("href", "/products");
  await expect(categories.locator("img")).toHaveCount(0);
  await expect(page.locator("#made-for-you")).toHaveCount(0);
  await expect(page.locator("#newsletter")).toBeAttached();

  // The tag hangs on the right, and unfolding it doesn't push the page down.
  const section = page.locator("section.cozi-tag");
  const card = page.locator(".cozi-tag__card");
  const closedHeight = (await section.boundingBox())!.height;
  await openTag(page);
  await expect.poll(async () => (await card.boundingBox())!.width).toBe(520);
  expect((await card.boundingBox())!.x).toBeGreaterThan(720);
  expect((await section.boundingBox())!.height).toBe(closedHeight);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBe(0);

  // The request page: the receipt on the left, the details beside it.
  await askForThrow(page);
  const receipt = (await page.getByRole("region", { name: "Custom order request" }).boundingBox())!;
  const details = (await page.getByRole("region", { name: "Your details" }).boundingBox())!;
  expect(details.x).toBeGreaterThan(receipt.x + receipt.width);
  expect(Math.abs(details.y - receipt.y)).toBeLessThan(2);
});

test("a piece: two steps, going back keeps what was typed, no €0.00", async ({ page }) => {
  await page.setViewportSize(PHONE);
  const sent = await captureRequests(page);
  await page.goto("/custom-order/chunky-throw");
  await expect(page.getByRole("heading", { level: 1, name: "Chunky throw" })).toBeVisible();
  await expect(page.getByText("1 of 2")).toBeVisible();

  // Nothing chosen: both errors show.
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.getByText("Choose a size.")).toBeVisible();
  await expect(page.getByText("Tell us your colours.")).toBeVisible();

  await page.getByRole("button", { name: "Medium" }).click();
  await page.getByLabel("Your colours").fill("Wine red and cream");
  await page.getByRole("button", { name: "In a month" }).click();
  await page.getByRole("button", { name: "Next", exact: true }).click();

  await expect(page.getByRole("heading", { level: 1, name: "Your details" })).toBeVisible();
  // No full address while the price isn't agreed.
  await expect(page.getByLabel("Street Address")).toHaveCount(0);
  await page.getByLabel("Your name").fill("Sarah");

  // Browser Back returns to the first step with everything kept.
  await page.goBack();
  await expect(page.getByRole("button", { name: "Medium" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByLabel("Your colours")).toHaveValue("Wine red and cream");
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.getByLabel("Your name")).toHaveValue("Sarah");
  await expect(page.locator("body")).not.toContainText(/[€£$₦]\s?0[.,]00/);

  await page.getByLabel("Email").fill("sarah@example.com");
  await page.getByRole("combobox", { name: "Delivery country" }).click();
  await page.getByRole("option", { name: "Other" }).click();
  await page.getByLabel("Which country?").fill("Spain");
  await page.getByRole("button", { name: "Send request" }).click();
  await expectSent(page, "Sarah", ["Chunky throw", "Medium", "Wine red and cream", "Spain"]);
  expect(sent[0]).toMatchObject({ pieceSlug: "chunky-throw", size: "Medium", neededBy: "In a month", country: "ES" });
});

test("Something else: the idea, then the same details step", async ({ page }) => {
  await page.setViewportSize(PHONE);
  const sent = await captureRequests(page);
  await page.goto("/custom-order/something-else");
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.getByText("Tell us what you have in mind so we can help.")).toBeVisible();
  await page.getByLabel("Your idea").fill("A cushion for my sofa, about 45cm");
  await page.getByLabel("Your colours").fill("Sage green");
  await page.getByRole("button", { name: "Next", exact: true }).click();

  await expect(page.getByText("2 of 2")).toBeVisible();
  await page.getByLabel("Your name").fill("Sarah");
  await page.getByLabel("Email").fill("sarah@example.com");
  await page.getByRole("button", { name: "Send request" }).click();
  await expectSent(page, "Sarah", ["A cushion for my sofa", "Sage green"]);
  expect(sent[0]).toMatchObject({ pieceName: "Something else", notes: "A cushion for my sofa, about 45cm", colours: "Sage green" });
});

test("an unknown piece is a 404", async ({ page }) => {
  const res = await page.goto("/custom-order/not-a-piece");
  expect(res?.status()).toBe(404);
});
