import { test, expect, type Page } from "@playwright/test";

/**
 * Phone/tablet homepage custom order hero (components/home/CustomOrderHero).
 *
 * Runs against the TEST Supabase project only (playwright.config.ts guards
 * that). Nothing here can reach the real shop:
 *   - POST /api/custom-order-request is fulfilled in the browser (never emailed);
 *   - every wa.me request is aborted (WhatsApp never opens).
 * Nothing here touches checkout or Stripe.
 *
 * Screenshots land in test-results/custom-order-hero/.
 */

const SHOTS = "test-results/custom-order-hero";

interface Mocks {
  posts: Record<string, unknown>[];
  whatsapp: string[];
}

async function openHome(page: Page): Promise<Mocks> {
  const mocks: Mocks = { posts: [], whatsapp: [] };
  // The intro overlay shows on a first visit: mark it as seen.
  await page.addInitScript(() => {
    try {
      localStorage.setItem("cozi_intro_v1", "1");
    } catch {}
  });
  await page.context().route("**/api/custom-order-request", async (route) => {
    mocks.posts.push(route.request().postDataJSON());
    await route.fulfill({ json: { ok: true, emailed: false } });
  });
  await page.context().route(/^https?:\/\/(api\.)?wa\.me\//, async (route) => {
    mocks.whatsapp.push(route.request().url());
    await route.abort();
  });
  const res = await page.goto("/");
  expect(res?.status()).toBe(200);
  return mocks;
}

const tagTitle = (page: Page) => page.getByRole("heading", { name: "Have it made for you" });
const replyTitle = (page: Page) => page.getByRole("heading", { name: "Where should we reply?" });
const combo = (page: Page, label: string) => page.getByRole("combobox", { name: label, exact: true });
const send = (page: Page) => page.getByRole("link", { name: "Send on WhatsApp" });

async function pick(page: Page, label: string, option: string) {
  await combo(page, label).click();
  await page.getByRole("option", { name: option, exact: true }).click();
  await expect(combo(page, label)).toHaveAttribute("aria-expanded", "false");
}

/** Waits for one POST (or proves none came) after the WhatsApp tap. */
async function settle(page: Page) {
  await page.waitForTimeout(500);
}

test.describe("phone (390 × 844)", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test("happy path: answers → contact → send posts the exact payload and opens WhatsApp", async ({ page }) => {
    const mocks = await openHome(page);
    await expect(tagTitle(page)).toBeVisible();
    // The desktop hero is not shown on phones.
    await expect(page.getByText("Handcrafted in Ireland", { exact: true })).toBeHidden();

    await pick(page, "I'd like a", "baby blanket");
    await pick(page, "in", "navy");
    await pick(page, "for", "a new baby");
    await pick(page, "and I need it", "in a month");
    await expect(combo(page, "in")).toContainText("navy");

    await page.getByRole("button", { name: "Ask for this piece" }).click();
    await expect(replyTitle(page)).toBeFocused();
    await expect(page.getByText("Step 2 of 2")).toBeVisible();

    await page.getByLabel("Your name").fill("Sarah");
    await page.getByLabel("Email or phone").fill("sarah@example.com");
    await page.getByLabel(/Anything else\?/).fill("Her name, Ava, in one corner");
    // "Your request" updates as they type.
    const summary = page.locator("p[aria-live]");
    await expect(summary).toContainText("I'd like a baby blanket in navy for a new baby, and I need it in a month.");
    await expect(summary).toContainText("Her name, Ava, in one corner");

    const popup = page.waitForEvent("popup");
    const post = page.waitForRequest("**/api/custom-order-request");
    await send(page).click();
    await post;
    await popup;
    await settle(page);

    expect(mocks.posts).toEqual([
      {
        name: "Sarah",
        contact: "sarah@example.com",
        category: "baby blanket",
        description:
          "I'd like a baby blanket in navy for a new baby, and I need it in a month.\nAnything else:\nHer name, Ava, in one corner",
      },
    ]);
    expect(mocks.whatsapp).toHaveLength(1);
    const text = new URL(mocks.whatsapp[0]).searchParams.get("text");
    expect(text).toBe(
      [
        "Hi! I'd like to place a custom order ✦",
        "",
        "I'd like a baby blanket in navy for a new baby, and I need it in a month.",
        "Anything else:",
        "Her name, Ava, in one corner",
        "",
        "Name: Sarah",
        "Contact: sarah@example.com",
      ].join("\n"),
    );
  });

  test("required fields: a clear message under the field, focus moves to it, nothing is sent", async ({ page }) => {
    const mocks = await openHome(page);
    await page.getByRole("button", { name: "Ask for this piece" }).click();

    await send(page).click();
    await expect(page.getByText("Please add your name.")).toBeVisible();
    await expect(page.getByText("Please add an email or phone number, so we can reply.")).toBeVisible();
    await expect(page.getByLabel("Your name")).toBeFocused();
    await expect(page.getByLabel("Your name")).toHaveAttribute("aria-invalid", "true");

    await page.getByLabel("Your name").fill("Sarah");
    await expect(page.getByText("Please add your name.")).toBeHidden();
    await send(page).click();
    await expect(page.getByLabel("Email or phone")).toBeFocused();

    await settle(page);
    expect(mocks.posts).toHaveLength(0);
    expect(mocks.whatsapp).toHaveLength(0);
  });

  test("something else: the description comes first and is required", async ({ page }) => {
    const mocks = await openHome(page);
    await pick(page, "I'd like a", "something else");
    await page.getByRole("button", { name: "Ask for this piece" }).click();

    const describe = page.getByLabel("What would you like us to make?");
    await expect(describe).toBeVisible();
    await expect(page.getByText("Anything else?")).toHaveCount(0);
    // It is the first field.
    const [describeBox, nameBox] = await Promise.all([describe.boundingBox(), page.getByLabel("Your name").boundingBox()]);
    expect(describeBox!.y).toBeLessThan(nameBox!.y);
    await expect(page.getByText("I'd like something else in wine red for myself, and I need it any time.")).toBeVisible();

    await page.getByLabel("Your name").fill("Sarah");
    await page.getByLabel("Email or phone").fill("+353 87 000 0000");
    await send(page).click();
    await expect(page.getByText("Please tell us what you'd like us to make.")).toBeVisible();
    await expect(describe).toBeFocused();
    await settle(page);
    expect(mocks.posts).toHaveLength(0);

    await describe.fill("A tea cosy");
    const popup = page.waitForEvent("popup");
    await send(page).click();
    await popup;
    await settle(page);
    expect(mocks.posts).toEqual([
      {
        name: "Sarah",
        contact: "+353 87 000 0000",
        category: "something else",
        description: "I'd like something else in wine red for myself, and I need it any time.\nWhat I'd like made:\nA tea cosy",
      },
    ]);
  });

  test("Back keeps every answer, both steps", async ({ page }) => {
    await openHome(page);
    await pick(page, "I'd like a", "bag");
    await pick(page, "in", "lilac");
    await page.getByRole("button", { name: "Ask for this piece" }).click();
    await page.getByLabel("Your name").fill("Sarah");
    await page.getByLabel(/Anything else\?/).fill("Long strap");

    await page.getByRole("button", { name: "← Back" }).click();
    await expect(tagTitle(page)).toBeFocused();
    await expect(combo(page, "I'd like a")).toContainText("bag");
    await expect(combo(page, "in")).toContainText("lilac");

    await page.getByRole("button", { name: "Ask for this piece" }).click();
    await expect(page.getByLabel("Your name")).toHaveValue("Sarah");
    await expect(page.getByLabel(/Anything else\?/)).toHaveValue("Long strap");
  });

  test("keyboard only: a selector opens, moves, chooses and cancels", async ({ page }) => {
    await openHome(page);
    const piece = combo(page, "I'd like a");
    await piece.focus();
    const activeOption = async () => {
      const id = await piece.getAttribute("aria-activedescendant");
      return id ? page.locator(`[id="${id}"]`).innerText() : null;
    };

    await page.keyboard.press("ArrowDown");
    await expect(piece).toHaveAttribute("aria-expanded", "true");
    await expect(page.getByRole("listbox", { name: "I'd like a" })).toBeVisible();
    expect(await activeOption()).toBe("throw");
    await page.keyboard.press("ArrowDown");
    expect(await activeOption()).toBe("baby blanket");
    await page.keyboard.press("End");
    expect(await activeOption()).toBe("something else");
    await page.keyboard.press("Home");
    expect(await activeOption()).toBe("throw");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    expect(await activeOption()).toBe("Moses basket");
    await page.keyboard.press("Enter");
    await expect(piece).toHaveAttribute("aria-expanded", "false");
    await expect(piece).toContainText("Moses basket");
    await expect(piece).toBeFocused();
    await expect(page.getByRole("option", { name: "Moses basket", includeHidden: true })).toHaveAttribute("aria-selected", "true");

    // Space opens; Escape closes without changing anything.
    await page.keyboard.press(" ");
    await expect(piece).toHaveAttribute("aria-expanded", "true");
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("Escape");
    await expect(piece).toHaveAttribute("aria-expanded", "false");
    await expect(piece).toContainText("Moses basket");
    await expect(piece).toBeFocused();

    // Tab reaches the next selector.
    await page.keyboard.press("Tab");
    await expect(combo(page, "in")).toBeFocused();
  });

  test("only one list open at a time; tapping outside closes it", async ({ page }) => {
    await openHome(page);
    // Open the bottom list, then tap a selector above it (an open list covers
    // the rows below it, as a native select would).
    await combo(page, "and I need it").click();
    await expect(combo(page, "and I need it")).toHaveAttribute("aria-expanded", "true");
    await combo(page, "in").click();
    await expect(combo(page, "in")).toHaveAttribute("aria-expanded", "true");
    await expect(combo(page, "and I need it")).toHaveAttribute("aria-expanded", "false");
    await expect(page.getByRole("listbox")).toHaveCount(1);

    // Tapping the selector again closes it.
    await combo(page, "in").click();
    await expect(combo(page, "in")).toHaveAttribute("aria-expanded", "false");

    await combo(page, "in").click();
    await tagTitle(page).click();
    await expect(combo(page, "in")).toHaveAttribute("aria-expanded", "false");
    await expect(page.getByRole("listbox")).toHaveCount(0);
  });

  test("the last list is not cut off by the tag", async ({ page }) => {
    await openHome(page);
    await combo(page, "and I need it").click();
    const last = page.getByRole("option", { name: "sooner" });
    await expect(last).toBeVisible();
    // The topmost element at the option's centre is the option itself.
    const box = (await last.boundingBox())!;
    const hit = await page.evaluate(
      ([x, y]) => document.elementFromPoint(x, y)?.closest("[role=option]")?.textContent ?? null,
      [box.x + box.width / 2, box.y + box.height / 2],
    );
    expect(hit).toBe("sooner");
  });

  test("tapping Send twice posts once", async ({ page }) => {
    const mocks = await openHome(page);
    await page.getByRole("button", { name: "Ask for this piece" }).click();
    await page.getByLabel("Your name").fill("Sarah");
    await page.getByLabel("Email or phone").fill("sarah@example.com");
    await send(page).click();
    await send(page).click();
    await settle(page);
    expect(mocks.posts).toHaveLength(1);
    // WhatsApp still opens both times (it is a plain link).
    expect(mocks.whatsapp).toHaveLength(2);
  });

  test("'Ask for this piece' is on the first screen, above the bottom nav", async ({ page }) => {
    await openHome(page);
    const button = page.getByRole("button", { name: "Ask for this piece" });
    await expect(button).toBeInViewport();
    const [buttonBox, navBox] = await Promise.all([
      button.boundingBox(),
      page.getByRole("navigation", { name: "Primary" }).last().boundingBox(),
    ]);
    expect(buttonBox!.y + buttonBox!.height).toBeLessThanOrEqual(navBox!.y);
  });
});

test.describe("no sideways scrolling", () => {
  for (const width of [320, 375, 390, 768]) {
    test(`${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await openHome(page);
      await expect(tagTitle(page)).toBeVisible();
      for (const state of ["closed", "colours open"]) {
        if (state === "colours open") await combo(page, "in").click();
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        expect(overflow, state).toBeLessThanOrEqual(0);
      }
    });
  }
});

test.describe("screenshots", () => {
  for (const width of [375, 768]) {
    test(`${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: width === 375 ? 812 : 1024 });
      await openHome(page);
      await expect(tagTitle(page)).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({ path: `${SHOTS}/${width}-step1.png` });
      await combo(page, "in").click();
      await page.screenshot({ path: `${SHOTS}/${width}-colours-open.png` });
      await page.keyboard.press("Escape");
      await page.getByRole("button", { name: "Ask for this piece" }).click();
      await page.getByLabel("Your name").fill("Sarah");
      await page.screenshot({ path: `${SHOTS}/${width}-step2.png` });
    });
  }
});

test.describe("desktop (1280)", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test("the desktop hero still shows and the new form does not", async ({ page }) => {
    await openHome(page);
    const h1 = page.getByRole("heading", { level: 1 });
    await expect(h1).toHaveCount(1);
    await expect(h1).toBeVisible();
    await expect(h1).toHaveText("Handmade blankets, bags & baby keepsakes");
    await expect(page.getByText("Handcrafted in Ireland", { exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "Shop the Collection" })).toBeVisible();
    await expect(tagTitle(page)).toBeHidden();
    await expect(page.getByRole("combobox")).toHaveCount(0);
    // The old custom order card stays on desktop.
    await expect(page.getByRole("heading", { name: "Want a piece in your colours?" })).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: `${SHOTS}/1280.png` });
  });
});
