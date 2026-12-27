import { test, expect } from "@playwright/test";
import { addTestReviews, removeTestReviews } from "./fixtures/testData";

/**
 * The homepage's pile of reviews. Runs against the TEST project only
 * (playwright.config.ts guards that); the reviews it adds are removed at the end.
 */

const LABEL = "E2E review";
const COUNT = 5;

test.beforeAll(async () => {
  await removeTestReviews(LABEL);
  await addTestReviews(LABEL, COUNT);
});
test.afterAll(() => removeTestReviews(LABEL));

for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
  test(`reviews pile at ${viewport.width}px: next, back, swipe, open, close`, async ({ page }) => {
    await page.addInitScript(() => {
      try { localStorage.setItem("cozi_intro_v1", "1"); } catch {}
    });
    await page.setViewportSize(viewport);
    await page.goto("/");
    const section = page.getByRole("region", { name: "Loved by the people who own them" });
    await section.scrollIntoViewIfNeeded();
    const card = section.getByRole("button", { name: /^Open review from/ });
    // Only the top card can be reached.
    await expect(card).toHaveCount(1);
    await expect(card).toContainText(`${LABEL} 1`);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBe(0);

    await section.getByRole("button", { name: "Next review" }).click();
    await expect(card).toContainText(`${LABEL} 2`);
    await expect(section.getByText(`2 of ${COUNT}`)).toBeVisible();
    await section.getByRole("button", { name: "Previous review" }).click();
    await section.getByRole("button", { name: "Previous review" }).click();
    await expect(card).toContainText(`${LABEL} ${COUNT}`);

    // A swipe to the left brings up the next one, and doesn't open anything.
    await page.waitForTimeout(600);
    await card.scrollIntoViewIfNeeded();
    const box = (await card.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + 150);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 - 120, box.y + 150, { steps: 6 });
    await page.mouse.up();
    await expect(card).toContainText(`${LABEL} 1`);
    await expect(page.getByRole("dialog")).toHaveCount(0);

    await page.waitForTimeout(600);
    await card.click();
    const dialog = page.getByRole("dialog", { name: new RegExp(`${LABEL} 1`) });
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(card).toBeFocused();
  });
}

test("no reviews on the shop page", async ({ page }) => {
  await page.goto("/products");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.locator("body")).not.toContainText(/reviews|loved by the people/i);
  await expect(page.getByText(new RegExp(LABEL))).toHaveCount(0);
});
