import { expect, test } from "@playwright/test";
import { demoHosts, openDemo } from "./support/hub";

// The hub itself: how projects are grouped, where each one leads, and that the
// two demos are live inside it. Tests tagged @demos need the demos up; the rest
// run against the hub alone, as CI does (npm run test:e2e:hub).

/** The live products, in the order they are shown, and the real site each one opens. */
const liveProducts = {
  Kulumi: "https://kulumi.app",
  "Pharmacy Storefront": "https://www.farmavilmo.com",
} as const;

test.describe("header", () => {
  test("links to GitHub and LinkedIn in a new tab, and to the email, side by side", async ({ page }) => {
    await page.goto("/");
    const header = page.getByRole("banner");

    const github = header.getByRole("link", { name: "GitHub" });
    const linkedin = header.getByRole("link", { name: "LinkedIn" });
    await expect(github).toHaveAttribute("href", /^https:\/\/github\.com\/[^/]+$/);
    await expect(linkedin).toHaveAttribute("href", /^https:\/\/(www\.)?linkedin\.com\/in\/[^/]+\/?$/);
    for (const link of [github, linkedin]) {
      await expect(link).toBeVisible();
      await expect(link).toHaveAttribute("target", "_blank");
      await expect(link).toHaveAttribute("rel", /noopener/);
    }

    // The email opens the mail app, not a tab, and shows its address on hover.
    const email = header.getByRole("link", { name: "Email" });
    await expect(email).toBeVisible();
    await expect(email).toHaveAttribute("href", /^mailto:[^@\s]+@[^@\s]+\.[a-z]+$/);
    await expect(email).not.toHaveAttribute("target", /.*/);
    expect(await email.getAttribute("title")).toBe((await email.getAttribute("href"))!.slice("mailto:".length));

    // The hub is named after its owner, and the name leads home.
    const home = header.getByRole("link", { name: /^.+ Portfolio Hub$/ });
    await expect(home).toBeVisible();
    await expect(home).toHaveAttribute("href", "/");

    // GitHub, LinkedIn, then Email, on one line.
    const boxes = await Promise.all([github, linkedin, email].map(async (link) => (await link.boundingBox())!));
    for (const [left, right] of [boxes.slice(0, 2), boxes.slice(1, 3)]) {
      expect(Math.abs(left.y - right.y), "on the same line").toBeLessThan(2);
      expect(left.x + left.width, "in the order GitHub, LinkedIn, Email").toBeLessThan(right.x);
    }
  });
});

test.describe("serving", () => {
  // public/_headers on Cloudflare Pages, docker/Caddyfile locally and in CI.
  test("sends its security headers, and nothing may frame it", async ({ page }) => {
    const headers = (await page.goto("/"))!.headers();

    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
    expect(headers["x-frame-options"]).toBe("DENY");
  });

  test("an unknown address gets the hub's 404 page, with a 404", async ({ page }) => {
    const response = await page.goto("/no-such-page");

    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { name: "This page doesn't exist" })).toBeVisible();
    await expect(page.getByRole("link", { name: /Back to the hub/ })).toHaveAttribute("href", "/");
  });
});

test.describe("about", () => {
  test("lists the degrees and the skills", async ({ page }) => {
    await page.goto("/");
    const about = page.locator("#about");

    await expect(about.getByRole("heading", { name: "Education" })).toBeVisible();
    for (const degree of ["Master of Information Technology", "Bachelor of Information Systems"]) {
      await expect(about.getByText(degree, { exact: true })).toBeVisible();
    }
    for (const skill of ["Python", "AWS", "Azure", "MySQL", "Redis", ".NET"]) {
      await expect(about.getByText(skill, { exact: true })).toBeVisible();
    }
  });
});

test.describe("terms", () => {
  for (const path of ["/", "/projects/barbershop"]) {
    test(`the footer on ${path} holds the copyright line and nothing else`, async ({ page }) => {
      await page.goto(path);

      await expect(page.getByRole("contentinfo")).toHaveText(/^© \d{4} .+\. All rights reserved\.$/);
    });
  }

  test("the portfolio projects may not be resold for production, under their group and on each page", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(
      page.locator("#projects-portfolio").getByText(/Reselling these projects for production deployment is not authorized/),
    ).toBeVisible();

    await page.goto("/projects/pharmacy");
    await expect(
      page.getByText(/Reselling this project for production deployment is not authorized/),
    ).toBeVisible();
  });
});

test.describe("a card's stack and details", () => {
  /** Per card, a few facts its panel must state: hosting first, where there is one. */
  const facts = {
    "#projects-production": {
      Kulumi: ["Cloudflare Workers", "AWS EC2", "SignalR", "Redis"],
      "Pharmacy Storefront": ["Cloudflare Pages", "AWS Lightsail", "MySQL 8.4"],
    },
    "#projects-portfolio": {
      BarberShop: ["SignalR", "SQL Server 2022", "Redis 7"],
      "Pharmacy Storefront": ["EF Core InMemory (demo)", "ASP.NET Core 9"],
      PortfolioHub: ["Cloudflare Pages", "Playwright"],
      HospitalityApp: ["Expo", "PostgreSQL"],
    },
  };

  test("opens on hover, whole inside the window, beside the card rather than over it", async ({
    page,
  }) => {
    await page.goto("/");
    const viewport = page.viewportSize()!;
    const header = (await page.getByRole("banner").boundingBox())!;

    for (const [group, cards] of Object.entries(facts)) {
      for (const [name, stated] of Object.entries(cards)) {
        const card = page.locator(`${group} a`, { hasText: name });
        const panel = page.locator(`#${await card.getAttribute("aria-describedby")}`);
        const what = `${name}'s panel (${group})`;

        await expect(panel, `${what} before the hover`).toBeHidden();
        await card.hover();
        await expect(panel, `${what} on hover`).toBeVisible();
        await expect(panel.getByText(`${name} · Stack & details`)).toBeVisible();
        for (const fact of stated) {
          await expect(panel.getByText(fact, { exact: true }), `${what}: ${fact}`).toBeVisible();
        }

        // The page can't be scrolled to it with the pointer still on the card.
        const box = (await panel.boundingBox())!;
        expect(box.x, `${what} starts off screen`).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width, `${what} ends off screen`).toBeLessThanOrEqual(viewport.width);
        expect(box.y, `${what} under the header`).toBeGreaterThanOrEqual(header.y + header.height);
        expect(box.y + box.height, `${what} below the fold`).toBeLessThanOrEqual(viewport.height);

        // The card stays in sight: the panel is about it, not instead of it.
        const cardBox = (await card.boundingBox())!;
        const overlaps =
          box.x < cardBox.x + cardBox.width &&
          cardBox.x < box.x + box.width &&
          box.y < cardBox.y + cardBox.height &&
          cardBox.y < box.y + box.height;
        expect(overlaps, `${what} covers its card`).toBe(false);

        // Gone once the pointer leaves, to a corner with nothing under it.
        await page.mouse.move(2, viewport.height - 2);
        await expect(panel, `${what} after the pointer left`).toBeHidden();
      }
    }
  });

  test("stays while the pointer moves onto it, and Escape closes it", async ({ page }) => {
    await page.goto("/");
    const card = page.locator("#projects-production a", { hasText: "Kulumi" });
    const panel = page.locator(`#${await card.getAttribute("aria-describedby")}`);

    await card.hover();
    await expect(panel).toBeVisible();
    await panel.hover();
    // Longer than the close delay: it would be gone by now if leaving the card closed it.
    await page.waitForTimeout(600);
    await expect(panel).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(panel).toBeHidden();
  });

  test("opens on keyboard focus, and the touch button stays hidden with a mouse", async ({ page }) => {
    await page.goto("/");
    const card = page.locator("#projects-portfolio a", { hasText: "BarberShop" });
    const id = await card.getAttribute("aria-describedby");
    const panel = page.locator(`#${id}`);

    await expect(page.locator(`button[aria-controls="${id}"]`)).toBeHidden();

    for (let presses = 0; presses < 40; presses++) {
      await page.keyboard.press("Tab");
      if (await card.evaluate((link) => link === document.activeElement)) break;
    }
    await expect(card).toBeFocused();
    await expect(panel).toBeVisible();

    await page.keyboard.press("Tab");
    await expect(panel).toBeHidden();
  });
});

test.describe("project grid", () => {
  test("groups live products apart from the portfolio, side by side, live products first", async ({ page }) => {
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

    // Side by side, apart: one live product alone above a scroll could pass for
    // all there is. Both panels start on the same line, live products on the left.
    const live = (await production.boundingBox())!;
    const built = (await portfolio.boundingBox())!;
    expect(Math.abs(live.y - built.y), "both groups start on the same line").toBeLessThan(2);
    expect(live.x + live.width, "the live products' panel ends before the portfolio's").toBeLessThan(built.x);

    for (const name of ["BarberShop", "Pharmacy Storefront", "PortfolioHub", "HospitalityApp"]) {
      await expect(portfolio.getByRole("heading", { name, exact: true })).toBeVisible();
    }
    // Kulumi leads the live products.
    await expect(production.locator("a h3")).toHaveText(Object.keys(liveProducts));
  });

  test("a live product only links out to production, in a new tab", async ({ page }) => {
    await page.goto("/");

    for (const [name, href] of Object.entries(liveProducts)) {
      const card = page.locator("#projects-production a", { hasText: name });
      await expect(card).toHaveAttribute("href", href);
      await expect(card).toHaveAttribute("target", "_blank");
      await expect(card).toHaveAttribute("rel", /noopener/);
    }

    // No project page, no embed: the hub never hosts a live product. (The
    // pharmacy's page is its demo's, a sandbox copy of the shop.)
    const response = await page.goto("/projects/kulumi");
    expect(response?.status()).toBe(404);
  });

  test("the pharmacy demo's page also leads to the real shop", async ({ page }) => {
    await page.goto("/projects/pharmacy");

    const shop = page.getByRole("link", { name: /Check out in production/ });
    await expect(shop).toHaveAttribute("href", liveProducts["Pharmacy Storefront"]);
    await expect(shop).toHaveAttribute("target", "_blank");
  });

  test("a project in development says so, on its card and its page, with no demo to open", async ({
    page,
  }) => {
    await page.goto("/");

    const card = page.locator("#projects-portfolio a", { hasText: "HospitalityApp" });
    await expect(card.getByText("In development", { exact: true })).toBeVisible();

    await card.click();
    await expect(page).toHaveURL(/\/projects\/hospitalityapp$/);
    await expect(page.getByRole("heading", { level: 2, name: "HospitalityApp" })).toBeVisible();
    await expect(page.getByText("In development", { exact: true })).toBeVisible();

    // Nothing to embed yet, and the source is private: neither is offered.
    await expect(page.getByText("Live demo", { exact: true })).toHaveCount(0);
    await expect(page.locator("iframe")).toHaveCount(0);
    await expect(page.getByText("Source is private", { exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: /GitHub/ })).toHaveCount(0);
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
    test("embeds the demo, live, from its own subdomain", { tag: "@demos" }, async ({ page }) => {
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

test.describe("language", { tag: "@demos" }, () => {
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
