import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests of the portfolio as a visitor meets it: the hub, and each
 * demo driven through the hub's embedded window (an iframe), not on its own.
 *
 * They run against a deployed portfolio, never a server they start:
 *   - locally, the production-like topology in local-prod/ (default URL below);
 *   - after a deploy, the real one: HUB_URL=https://<domain> npm run test:e2e
 *
 * One worker, in file order: the demos are shared — the same seeded data and
 * the same demo logins for everyone — and their sign-in endpoints are rate
 * limited per IP (the pharmacy's to 10 sign-ins per 5 minutes), so tests run
 * one after another and reuse sessions within a file. See e2e/README.md.
 */
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : [["list"]],

  use: {
    baseURL: process.env.HUB_URL ?? "http://portfolio.localhost:8088",
    // A visitor in New Zealand, whatever machine runs the suite: the demos
    // must open in English and show the shop's local time.
    locale: "en-NZ",
    timezoneId: "Pacific/Auckland",
    viewport: { width: 1440, height: 900 },
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },

  projects: [
    {
      name: "chromium",
      testIgnore: /mobile\.spec\.ts/,
      use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } },
    },
    // Phones: the layout checks in mobile.spec.ts, on two engines and widths -
    // a Pixel 7 (Chromium, 412 px) and an iPhone 13 mini (WebKit, 375 px, the
    // narrowest screen still common).
    { name: "mobile-chrome", testMatch: /mobile\.spec\.ts/, use: { ...devices["Pixel 7"] } },
    { name: "mobile-safari", testMatch: /mobile\.spec\.ts/, use: { ...devices["iPhone 13 Mini"] } },
  ],
});
