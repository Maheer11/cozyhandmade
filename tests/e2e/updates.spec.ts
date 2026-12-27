import { test, expect, type Request } from "@playwright/test";
import { config as loadEnv } from "dotenv";
import path from "path";
import { testCustomer } from "./fixtures/testData";

/**
 * Admin "Updates": compose → preview → send test.
 *
 * Signs in for real (as the E2E test user, made an admin for the test server
 * only: playwright.config.ts passes E2E_ADMIN_EMAIL as ADMIN_EMAILS). Every
 * API call that would write to the database or send email is mocked in the
 * browser, so nothing is saved and nothing is sent:
 *   POST  /api/admin/updates            (create draft)   → mocked
 *   PATCH /api/admin/updates/:id        (save draft)     → mocked
 *   POST  /api/admin/updates/:id/test   (send test)      → mocked
 *   POST  /api/admin/updates/:id/send   (broadcast)      → fails the test if called
 * The preview endpoint is real: it only renders HTML and reads nothing.
 * Cloudinary image requests are answered with a 1×1 PNG.
 *
 * Requires in .env.test: E2E_ADMIN_EMAIL = the email of TEST_CHECKOUT_USER_ID.
 */

const { parsed } = loadEnv({ path: path.resolve(__dirname, "../../.env.test") });
const ADMIN_EMAIL = parsed?.E2E_ADMIN_EMAIL?.trim().toLowerCase();

const DRAFT_ID = "11111111-2222-3333-4444-555555555555";
const PIXEL = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

function dto(body: Record<string, unknown>) {
  return {
    id: DRAFT_ID,
    subject: body.subject ?? "",
    previewText: body.previewText ?? "",
    blocks: body.blocks ?? [],
    status: "draft",
    editable: true,
    recipientCount: null,
    sentAt: null,
    sentBy: null,
    lastError: null,
    createdAt: "2026-12-03T10:00:00Z",
    updatedAt: "2026-12-03T10:00:00Z",
  };
}

test.skip(!ADMIN_EMAIL, "Set E2E_ADMIN_EMAIL in .env.test (the test user's email) to run the Updates E2E test.");

test("compose → preview (desktop + mobile) → send test, with Resend mocked", async ({ page }) => {
  const customer = await testCustomer();
  expect(customer.email.toLowerCase(), "E2E_ADMIN_EMAIL must be the email of TEST_CHECKOUT_USER_ID").toBe(ADMIN_EMAIL);

  /* ── Mocks ── */
  const writes: { method: string; url: string; body: Record<string, unknown> }[] = [];
  const record = (r: Request) => writes.push({ method: r.method(), url: r.url(), body: r.postDataJSON() ?? {} });

  await page.route("https://res.cloudinary.com/**", (route) => route.fulfill({ contentType: "image/png", body: PIXEL }));
  await page.route("**/api/admin/updates", async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    record(route.request());
    await route.fulfill({ status: 201, json: { update: dto(route.request().postDataJSON()) } });
  });
  await page.route(`**/api/admin/updates/${DRAFT_ID}`, async (route) => {
    record(route.request());
    await route.fulfill({ json: { update: dto(route.request().postDataJSON() ?? {}) } });
  });
  await page.route(`**/api/admin/updates/${DRAFT_ID}/test`, async (route) => {
    record(route.request());
    await route.fulfill({ json: { ok: true, to: ADMIN_EMAIL } });
  });
  let broadcastCalled = false;
  await page.route("**/api/admin/updates/*/send", async (route) => {
    broadcastCalled = true;
    await route.fulfill({ status: 500, json: { error: "must not be called in tests" } });
  });

  /* ── Sign in as admin ── */
  await page.goto("/auth/login?next=/admin/updates/new");
  await page.locator("#email").fill(customer.email);
  await page.locator("#password").fill(customer.password);
  await page.locator("button[type='submit']").click();
  await page.waitForURL((u) => u.pathname === "/admin/updates/new", { timeout: 30_000 });
  await expect(page.getByRole("heading", { name: "New update" })).toBeVisible();

  /* ── Compose ── */
  await page.getByLabel("Subject line").fill("New in: winter knits");
  await page.getByLabel("Preview text").fill("Three new pieces, made by hand.");

  await page.getByRole("button", { name: "+ Heading" }).click();
  await page.getByLabel("Heading", { exact: true }).fill("Winter knits are here");

  await page.getByRole("button", { name: "+ Text" }).click();
  const text = page.getByRole("textbox", { name: "Text", exact: true });
  await text.fill("Soft and warm");
  await text.selectText();
  await page.getByRole("button", { name: "Bold" }).click();
  await expect(text).toHaveValue("**Soft and warm**");

  await page.getByRole("button", { name: "+ Gallery" }).click();
  for (const n of [1, 2, 3]) {
    await page.getByRole("button", { name: "Add by URL" }).click();
    await page.getByLabel("Image URL").nth(n - 1).fill(`https://res.cloudinary.com/demo/image/upload/v1/updates/knit-${n}.jpg`);
    await page.getByLabel("Alt text").nth(n - 1).fill(`Knit ${n}`);
  }
  await page.getByLabel("Caption").first().fill("Chunky hat");

  await page.getByRole("button", { name: "+ Button" }).click();
  await page.getByLabel("Button label").fill("Shop the collection");
  await page.getByLabel("Button URL").fill("https://cozihandmade.com/products");

  /* ── Reorder: drag the text block above the heading, then put it back with ↑/↓ ── */
  const blockTypes = () => page.locator("[data-testid^='block-']").evaluateAll((els) => els.map((e) => e.getAttribute("data-testid")));
  await page.getByRole("button", { name: /Drag to reorder Text block 2/ }).dragTo(page.getByTestId("block-heading"));
  await expect.poll(blockTypes).toEqual(["block-text", "block-heading", "block-gallery", "block-button"]);
  await page.getByRole("button", { name: "Move Text block 1 down" }).click();
  await expect.poll(blockTypes).toEqual(["block-heading", "block-text", "block-gallery", "block-button"]);

  /* ── Preview: the server-rendered email ── */
  const frame = page.frameLocator("[data-testid='preview-frame']");
  await expect(frame.locator("h1")).toHaveText("Winter knits are here");
  await expect(frame.locator("strong")).toHaveText("Soft and warm");
  await expect(frame.locator("img[alt^='Knit']")).toHaveCount(3);
  await expect(frame.locator("a:has(img[alt^='Knit'])")).toHaveCount(3); // every gallery image linked
  await expect(frame.getByText("Chunky hat")).toBeVisible();
  await expect(frame.getByRole("link", { name: "Shop the collection" })).toHaveAttribute("href", "https://cozihandmade.com/products");
  await expect(frame.getByText("5B Belmayne Avenue", { exact: false })).toBeVisible();
  await expect(frame.getByRole("link", { name: "Unsubscribe" })).toHaveAttribute("href", "{{{RESEND_UNSUBSCRIBE_URL}}}");

  const previewFrame = page.getByTestId("preview-frame");
  await expect(previewFrame).toHaveAttribute("data-width", "700");
  await page.getByRole("tab", { name: /Mobile/ }).click();
  await expect(previewFrame).toHaveAttribute("data-width", "375");
  expect(Math.round((await previewFrame.boundingBox())!.width)).toBe(375);
  // on a phone the grid wraps to one image per row
  const tops = await frame.locator("img[alt^='Knit']").evaluateAll((imgs) => imgs.map((i) => Math.round(i.getBoundingClientRect().top)));
  expect(new Set(tops).size).toBe(3);

  await page.getByRole("tab", { name: "Plain text" }).click();
  await expect(page.getByTestId("preview-text")).toContainText("WINTER KNITS ARE HERE");
  await expect(page.getByTestId("preview-text")).toContainText("Shop the collection: https://cozihandmade.com/products");

  /* ── Send test ── */
  // No address box: the test always goes to the signed-in owner's own email.
  await expect(page.getByTestId("test-recipient")).toHaveText(ADMIN_EMAIL!);
  await page.getByRole("button", { name: "Send test" }).click();
  await expect(page.getByRole("status")).toContainText(`Test sent to ${ADMIN_EMAIL}.`);

  const created = writes.find((w) => w.method === "POST" && w.url.endsWith("/api/admin/updates"));
  expect(created?.body).toMatchObject({ subject: "New in: winter knits", previewText: "Three new pieces, made by hand." });
  expect((created?.body.blocks as { type: string }[]).map((b) => b.type)).toEqual(["heading", "text", "gallery", "button"]);
  const testSend = writes.find((w) => w.url.endsWith(`/${DRAFT_ID}/test`));
  expect(testSend?.body).toEqual({}); // the browser never chooses the recipient
  await expect(page).toHaveURL(new RegExp(`/admin/updates/${DRAFT_ID}$`));

  /* ── Broadcast is switched off outside production ── */
  await expect(page.getByRole("button", { name: "Send to all subscribers" })).toBeDisabled();
  expect(broadcastCalled).toBe(false);
});
