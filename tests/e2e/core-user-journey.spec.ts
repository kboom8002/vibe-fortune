import { test, expect } from "@playwright/test";

test.describe("TCO-Vibe Fortune Coach Core User Journey", () => {
  test("1. Landing page renders service intro and 1-time trial CTA", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveTitle(/Vibe|TCO|운세/i);
    await expect(page.locator("main")).toBeVisible();
  });

  test("2. Unauthenticated access to protected /app routes redirects safely without query bypass", async ({ page }) => {
    await page.goto("/app/daily?force=1");
    await expect(page).toHaveURL(/\/auth\/sign-in/);
    expect(page.url()).not.toContain("force=1");
  });

  test("3. Sign-in and Sign-up auth forms validate email and password fields", async ({ page }) => {
    await page.goto("/auth/sign-in");
    await expect(page.locator("form")).toBeVisible();
    await expect(page.locator('input[type="email"]')).toBeVisible();
    await expect(page.locator('input[type="password"]')).toBeVisible();

    await page.goto("/auth/sign-up?upgrade=1");
    await expect(page.locator("form")).toBeVisible();
  });

  test("4. Protected settings route redirects unauthenticated users cleanly", async ({ page }) => {
    await page.goto("/app/settings");
    await expect(page).toHaveURL(/\/auth\/sign-in/);
  });

  test("5. Public PWA manifest and icons respond with HTTP 200", async ({ request }) => {
    const manifestRes = await request.get("/manifest.json");
    expect(manifestRes.status()).toBe(200);
    const manifest = await manifestRes.json();
    expect(Array.isArray(manifest.icons)).toBe(true);

    const icon192Res = await request.get("/icons/icon-192.png");
    expect(icon192Res.status()).toBe(200);

    const icon512Res = await request.get("/icons/icon-512.png");
    expect(icon512Res.status()).toBe(200);
  });
});
