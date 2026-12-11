import path from "node:path";

import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { COOKIE_NAME, sessionToken } from "../src/lib/auth/testSession";
import mapRun from "../src/lib/scorecard/fixtures/map-run.json";
import { PICTURE_LINK_KEYS } from "../src/lib/scorecard/pictures";

import { browserAdmin, scorecardToken } from "./fixtures";

// Keep the package families and connections while making screenshots independent of picture hosts.
const scorecard = {
  ...mapRun,
  items: mapRun.items.map((item) => ({
    ...item,
    links: Object.fromEntries(Object.entries(item.links).filter(([key]) => !PICTURE_LINK_KEYS.has(key))),
  })),
};

async function checkAccessibility(page: Page) {
  const results = await new AxeBuilder({ page }).analyze();
  const violations = results.violations.flatMap(({ id, nodes }) =>
    nodes.map(({ target, failureSummary }) => ({ id, target, failureSummary })),
  );
  expect(violations).toEqual([]);
}

test.beforeEach(async ({ context, baseURL }) => {
  await context.route("**/*", (route) => {
    return new URL(route.request().url()).origin === baseURL ? route.continue() : route.abort();
  });
});

test("a signed-out visitor reaches the sign-in without seeing the requested page", async ({ page }) => {
  await page.goto("/packages");
  await expect(page).toHaveURL(/\/signin\?callbackUrl=%2Fpackages$/);
  await expect(page.getByRole("heading", { name: "Private site" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Sign in with Google" })).toBeVisible();
  await expect(page.getByTestId("admin-toolbar")).toHaveCount(0);
  await checkAccessibility(page);
  await expect(page).toHaveScreenshot("sign-in.png");
});

test("a refused visitor can return to sign-in", async ({ page }) => {
  await page.goto("/not-allowed?error=AccessDenied");
  await expect(page.getByRole("heading", { name: "Not allowed" })).toBeVisible();
  await checkAccessibility(page);
  await page.getByRole("link", { name: "Use another account" }).click();
  await expect(page.getByRole("heading", { name: "Private site" })).toBeVisible();
});

test("security headers reach both the sign-in page and the public API", async ({ request }) => {
  for (const path of ["/signin", "/api/openapi.json"]) {
    const response = await request.get(path);
    expect(response.ok()).toBe(true);
    const headers = response.headers();
    expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
    expect(headers["x-frame-options"]).toBe("DENY");
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["x-powered-by"]).toBeUndefined();
  }
});

test.describe("signed-in pages", () => {
  test.beforeAll(async ({ request }) => {
    const uploaded = await request.post("/api/v1/scorecard", {
      headers: { Authorization: `Bearer ${scorecardToken}` },
      data: scorecard,
    });
    expect(uploaded.ok(), await uploaded.text()).toBe(true);
  });

  test.beforeEach(async ({ context, baseURL, page }) => {
    if (!baseURL) throw new Error("Playwright baseURL is required");
    await context.addCookies([{ name: COOKIE_NAME, value: await sessionToken(browserAdmin), url: baseURL }]);
    await page.clock.setFixedTime(new Date("2026-11-09T13:15:00Z"));
  });

  test("the dashboard renders and signing out closes it", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Telemetry for live SumiLabu products" })).toBeVisible();
    await expect(page.getByText("No devices have reported into this project yet.")).toBeVisible();
    await expect(page.getByText("05:15:00")).toBeVisible();
    await checkAccessibility(page);
    await expect(page).toHaveScreenshot("dashboard.png");

    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page.getByRole("heading", { name: "Private site" })).toBeVisible();
    await page.goto("/");
    await expect(page).toHaveURL(/\/signin$/);
  });

  test("the scorecard displays the uploaded packages", async ({ page }) => {
    await page.goto("/packages");
    await expect(page.getByRole("heading", { name: "Package scorecard" })).toBeVisible();
    await expect(page.getByRole("button", { name: /kazoku-ui/ }).first()).toBeVisible();
    await checkAccessibility(page);
    await expect(page).toHaveScreenshot("scorecard.png", { stylePath: path.join(__dirname, "screenshots.css") });
  });

  test("the package map switches views", async ({ page }) => {
    await page.goto("/packages/map");
    await expect(page.getByRole("heading", { name: "How the packages fit together" })).toBeVisible();
    await expect(page.getByRole("tab", { name: "Map", selected: true })).toBeVisible();
    const packageLink = page.getByRole("link", { name: "kazoku-ui", exact: true });
    await expect(packageLink).toBeVisible();
    await expect(packageLink).toHaveAccessibleDescription(/open its scorecard/i);
    await checkAccessibility(page);
    await expect(page).toHaveScreenshot("package-map.png");

    await page.getByRole("tab", { name: "Package by package" }).click();
    await expect(page.getByRole("tab", { name: "Package by package", selected: true })).toBeVisible();
    await expect(page).toHaveURL(/#tab=packages$/);
  });
});
