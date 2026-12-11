import { defineConfig } from "@playwright/test";

import { browserAdmin, browserDatabaseUrl, scorecardToken } from "./e2e/fixtures";
import { TEST_SECRET } from "./src/lib/auth/testSession";

const host = "127.0.0.1";
const port = 6530;
const baseURL = `http://${host}:${port}`;

export default defineConfig({
  testDir: "./e2e",
  globalSetup: "./e2e/database.ts",
  forbidOnly: !!process.env.CI,
  updateSnapshots: "none",
  workers: 1,
  snapshotPathTemplate: "{testDir}/__screenshots__/{testFilePath}/{arg}{ext}",
  expect: {
    toHaveScreenshot: { animations: "disabled", scale: "css", maxDiffPixelRatio: 0.001 },
  },
  use: {
    browserName: "chromium",
    baseURL,
    viewport: { width: 1280, height: 900 },
    colorScheme: "light",
    locale: "en-US",
    timezoneId: "UTC",
  },
  webServer: {
    command: `pnpm exec next start --hostname ${host} --port ${port}`,
    url: `${baseURL}/signin`,
    reuseExistingServer: false,
    env: {
      DATABASE_URL: browserDatabaseUrl,
      DIRECT_URL: browserDatabaseUrl,
      AUTH_SECRET: TEST_SECRET,
      SUMILABU_ADMIN_EMAILS: browserAdmin,
      AUTH_GOOGLE_ID: "playwright.apps.googleusercontent.com",
      AUTH_GOOGLE_SECRET: "playwright-google-fixture",
      NEXTAUTH_URL: baseURL,
      NEXTAUTH_URL_INTERNAL: baseURL,
      NEXT_TELEMETRY_DISABLED: "1",
      DASHBOARD_UTC_OFFSET_HOURS: "-8",
      DEFAULT_PROJECT_KEY: "default",
      PROJECT_TOKENS_JSON: "{}",
      SCORECARD_TOKEN: scorecardToken,
    },
  },
});
