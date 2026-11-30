import { expect, test } from "@playwright/test";
import { demoHosts, openDemo } from "./support/hub";

// The hub itself: how projects are grouped, where each one leads, and that the
// two demos are live inside it.

test.describe("project grid", () => {
  test("groups live products apart from the portfolio, live products first", async ({ page }) => {
    await page.goto("/");

    const production = page.locator("#projects-production");
    const portfolio = page.locator("#projects-portfolio");

    await expect(production.getByRole("heading", { name: "In production" })).toBeVisible();
    await expect(portfolio.getByRole("heading", { name: "Development & portfolio" })).toBeVisible();

    // Live products come first.
    const order = await page
      .locator("#projects-production, #projects-portfolio")
      .evaluateAll((sections) => sections.map((s) => s.id));
    expect(order).toEqual(["projects-production", "projects-portfolio"]);

    for (const name of ["BarberShop", "Pharmacy Storefront", "PortfolioHub"]) {
      await expect(portfolio.getByRole("heading", { name, exact: true })).toBeVisible();
    }
    await expect(production.getByRole("heading", { name: "Kulumi", exact: true })).toBeVisible();
  });

  test("a live product only links out to production, in a new tab", async ({ page }) => {
    await page.goto("/");

    const kulumi = page.locator("#projects-production a", { hasText: "Kulumi" });
    await expect(kulumi).toHaveAttribute("href", "https://kulumi.app");
    await expect(kulumi).toHaveAttribute("target", "_blank");
    await expect(kulumi).toHaveAttribute("rel", /noopener/);

    // No project page, no embed: the hub never hosts a live product.
    const response = await page.goto("/projects/kulumi");
    expect(response?.status()).toBe(404);
  });

  test("each portfolio card opens its project page", async ({ page }) => {
    await page.goto("/");

    await page.locator("#projects-portfolio a", { hasText: "BarberShop" }).click();
    await expect(page).toHaveURL(/\/projects\/barbershop$/);
    await expect(page.getByRole("heading", { level: 1, name: "BarberShop" })).toBeVisible();
  });
});

for (const slug of ["barbershop", "pharmacy"] as const) {
  test.describe(`${slug} project page`, () => {
    test("embeds the demo, live, from its own subdomain", async ({ page }) => {
      const documentResponse = page.waitForResponse(
        (r) => demoHosts[slug].site.test(r.url()) && r.request().resourceType() === "document",
      );

      const { context } = await openDemo(page, slug);

      expect(context().url()).toMatch(demoHosts[slug].site);

      // The demo says who may frame it, and the hub is on that list.
      const csp = (await documentResponse).headers()["content-security-policy"] ?? "";
      expect(csp).toContain("frame-ancestors");
      expect(csp).toContain(new URL(page.url()).origin);
    });

    test("has a read-me with screenshots and a link to the source", async ({ page }) => {
      await page.goto(`/projects/${slug}`);

      await expect(page.getByText("Read me", { exact: true })).toBeVisible();
      await expect(page.getByText("Screenshots", { exact: true })).toBeVisible();
      await expect(page.getByText("Restrictions", { exact: true })).toBeVisible();

      const source = page.getByRole("link", { name: /Source on GitHub/ });
      await expect(source).toHaveAttribute("href", /^https:\/\/github\.com\/EduardoHAnacleto\/.+-Demo$/);
    });
  });
}

test.describe("language", () => {
  // Every demo opens in English, also for a visitor whose browser prefers
  // Portuguese (the original shops are Brazilian, and both apps speak PT).
  test.use({ locale: "pt-BR" });

  test("the BarberShop demo opens in English for a Portuguese browser", async ({ page }) => {
    const { frame, context } = await openDemo(page, "barbershop");

    await expect(frame.getByRole("link", { name: "Book Now" }).first()).toBeVisible();
    expect(new URL(context().url()).pathname).not.toMatch(/^\/pt-BR/);
  });

  test("the Pharmacy demo opens in English for a Portuguese browser", async ({ page }) => {
    const { frame } = await openDemo(page, "pharmacy");

    await expect(frame.locator("html")).toHaveAttribute("lang", "en-NZ");
    await expect(frame.getByRole("link", { name: "Log in" }).first()).toBeVisible();
  });
});
