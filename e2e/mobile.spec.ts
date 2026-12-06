import { expect, test, type Frame, type FrameLocator, type Locator, type Page } from "@playwright/test";
import { demoFrame, openDemo } from "./support/hub";

// The portfolio on a phone. Runs on the phone projects only (see
// playwright.config.ts): a Pixel 7 in Chromium and an iPhone 13 mini in WebKit,
// the narrowest screen still common. The demos are checked inside the hub's
// window, which on a phone is narrower still than the screen.
//
// What "fits" means here: nothing makes the page scroll sideways, controls sit
// inside the screen where a thumb can reach them, and the demos are usable in
// the space the hub gives them. Each test also saves a screenshot of what it
// checked, attached to the report.

/** Elements wider than the document, by tag and class, for the failure message. */
async function sidewaysScroll(target: Page | Frame) {
  return target.evaluate(() => {
    const width = document.documentElement.clientWidth;
    const culprits = [...document.querySelectorAll<HTMLElement>("body *")]
      .filter((el) => {
        const box = el.getBoundingClientRect();
        if (box.width === 0 || box.height === 0) return false;
        // Inside a container that scrolls on its own (a wide table in a
        // scrolling wrapper) is fine: the page itself does not move.
        for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
          const style = getComputedStyle(p);
          if (["auto", "scroll", "hidden", "clip"].includes(style.overflowX)) return false;
        }
        return box.right > width + 1 || box.left < -1;
      })
      .slice(0, 5)
      .map((el) => `${el.tagName.toLowerCase()}.${el.className.toString().slice(0, 60)}`);
    return {
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: width,
      culprits,
    };
  });
}

async function expectNoSidewaysScroll(target: Page | Frame, what: string) {
  const { scrollWidth, clientWidth, culprits } = await sidewaysScroll(target);
  expect(scrollWidth, `${what} scrolls sideways; wider than the screen: ${culprits.join(", ")}`)
    .toBeLessThanOrEqual(clientWidth + 1);
}

/** Left and right edges, in the page's coordinates. */
type Bounds = { left: number; right: number };

/** The screen's edges. */
function screen(page: Page): Bounds {
  return { left: 0, right: page.viewportSize()!.width };
}

/**
 * The demo window's edges. Playwright measures an element inside the iframe in
 * the page's coordinates, frame offset included, so that is what it is held to.
 */
async function demoBounds(page: Page): Promise<Bounds> {
  const box = (await page.locator('[data-testid="demo-window"] iframe').boundingBox())!;
  return { left: box.x, right: box.x + box.width };
}

/** The element is within the bounds horizontally: not cut off on either side. */
async function expectWithin(locator: Locator, bounds: Bounds, what: string) {
  const box = await locator.boundingBox();
  expect(box, `${what} is not rendered`).not.toBeNull();
  expect(box!.x, `${what} starts off screen`).toBeGreaterThanOrEqual(bounds.left - 1);
  expect(box!.x + box!.width, `${what} ends off screen`).toBeLessThanOrEqual(bounds.right + 1);
}

/**
 * The BarberShop demo's logins panel, open. It starts as a "Demo logins" pill
 * or as the panel itself, and mounts after the page: wait for either first.
 */
async function openDemoLogins(frame: FrameLocator) {
  const show = frame.getByRole("button", { name: "Show demo logins" });
  const panel = frame.getByRole("region", { name: "Portfolio demo" });
  await expect(show.or(panel)).toBeVisible();
  if (await show.isVisible()) await show.click();
  await expect(panel).toBeVisible();
  return panel;
}

async function snapshot(page: Page, name: string) {
  await test.info().attach(name, { body: await page.screenshot(), contentType: "image/png" });
}

// Leave every test on a blank page, so the demos' open connections - the
// BarberShop admin's SignalR WebSockets above all - close while the page is
// still there to close them. Left open, WebKit's network process on Windows
// outlives the browser and Playwright waits five minutes for it at the end.
test.afterEach(async ({ page }) => {
  await page.goto("about:blank");
});

test.describe("the hub on a phone", () => {
  test("the home page fits: header, hero, and one card per row", async ({ page }) => {
    await page.goto("/");
    const width = page.viewportSize()!.width;

    await expectNoSidewaysScroll(page, "the home page");

    // The profiles and the email shrink to their marks on a phone, so all five fit.
    for (const name of ["About", "Projects", "GitHub", "LinkedIn", "Email"]) {
      await expectWithin(page.getByRole("banner").getByRole("link", { name }), screen(page), `the ${name} link`);
    }

    await page.locator("#projects").scrollIntoViewIfNeeded();

    // On a phone the groups stack, so both are named, with their counts, before
    // the first begins — the live one alone could pass for all there is.
    const groups = page.getByRole("navigation", { name: "Project groups" });
    for (const name of ["In production", "Development & portfolio"]) {
      const link = groups.getByRole("link", { name: new RegExp(`^${name}`) });
      await expect(link).toBeVisible();
      await expectWithin(link, screen(page), `the "${name}" group link`);
    }
    const index = (await groups.boundingBox())!;
    const first = (await page.locator("#projects-production").boundingBox())!;
    expect(index.y + index.height, "the group index above the first group").toBeLessThanOrEqual(first.y);

    const cards = page.locator("#projects-portfolio a[href^='/projects/'], #projects-production a[href^='http']");
    await expect(cards.first()).toBeVisible();

    // One column: every card starts at the same x and uses the row's width.
    const boxes = await cards.evaluateAll((links) =>
      links.map((link) => {
        const box = link.getBoundingClientRect();
        return { x: Math.round(box.x), width: Math.round(box.width) };
      }),
    );
    expect(new Set(boxes.map((b) => b.x)).size, "cards side by side on a phone").toBe(1);
    for (const box of boxes) {
      expect(box.x + box.width).toBeLessThanOrEqual(width);
      expect(box.width, "a card narrower than half the screen").toBeGreaterThan(width * 0.75);
    }

    await snapshot(page, "home-projects");
  });

  for (const slug of ["barbershop", "pharmacy"] as const) {
    test(`the ${slug} page fits, with a demo window tall enough to use`, { tag: "@demos" }, async ({ page }) => {
      await openDemo(page, slug);
      const { height } = page.viewportSize()!;

      await expectNoSidewaysScroll(page, `the ${slug} page`);

      const window = page.getByTestId("demo-window");
      await expectWithin(window, screen(page), "the demo window");
      const box = (await window.boundingBox())!;
      // Most of the screen, so the demo is usable without zooming out.
      expect(box.height, "the demo window is too short to use").toBeGreaterThanOrEqual(
        Math.min(420, height * 0.6),
      );

      await expectWithin(page.getByRole("link", { name: /^GitHub/ }).first(), screen(page), "the GitHub link");
      await expectWithin(page.getByRole("link", { name: "← Hub" }), screen(page), "the way back to the hub");

      await snapshot(page, `${slug}-page`);

      // The read-me below the demo, gallery included.
      await page.getByText("Screenshots", { exact: true }).scrollIntoViewIfNeeded();
      await expectNoSidewaysScroll(page, `the ${slug} read-me`);
      await snapshot(page, `${slug}-readme`);
    });
  }

  test("a card's stack and details open under it from a button, within the screen", async ({ page }) => {
    await page.goto("/");

    // No hover on a touch screen: each card has a button instead.
    for (const [group, name, fact] of [
      ["#projects-production", "Kulumi", "AWS EC2"],
      ["#projects-portfolio", "BarberShop", "SignalR"],
    ] as const) {
      const card = page.locator(`${group} a`, { hasText: name });
      const id = await card.getAttribute("aria-describedby");
      const button = page.locator(`button[aria-controls="${id}"]`);
      const panel = page.locator(`#${id}`);

      await button.scrollIntoViewIfNeeded();
      await expect(button).toHaveAttribute("aria-expanded", "false");
      await expect(panel).toBeHidden();

      await button.click();
      await expect(button).toHaveAttribute("aria-expanded", "true");
      await expect(panel.getByText(fact, { exact: true })).toBeVisible();
      await expectWithin(panel, screen(page), `${name}'s panel`);
      await expectNoSidewaysScroll(page, `the home page with ${name}'s panel open`);

      // In place, right under its button.
      const buttonBox = (await button.boundingBox())!;
      const panelBox = (await panel.boundingBox())!;
      expect(panelBox.y, `${name}'s panel under its button`).toBeGreaterThanOrEqual(buttonBox.y + buttonBox.height);
      await snapshot(page, `details-${name.toLowerCase()}`);

      await button.click();
      await expect(panel).toBeHidden();
    }
  });

  test("the page of a project in development fits, its badge beside the name", async ({ page }) => {
    await page.goto("/projects/hospitalityapp");

    await expectNoSidewaysScroll(page, "the HospitalityApp page");
    await expectWithin(page.getByText("In development", { exact: true }), screen(page), "the in-development badge");
    await expectWithin(page.getByRole("link", { name: "← Hub" }), screen(page), "the way back to the hub");

    await snapshot(page, "hospitalityapp-page");
  });
});

test.describe("the hub on a small phone", () => {
  test.use({ viewport: { width: 320, height: 640 } });

  test("the header fits at 320px: the logo and the links, none overlapping", async ({ page }) => {
    await page.goto("/");
    const header = page.getByRole("banner");

    // About gives way below 360px; the rest stays.
    await expect(header.getByRole("link", { name: "About" })).toBeHidden();

    const items = [
      header.getByRole("link", { name: /Portfolio Hub$/ }),
      ...["Projects", "GitHub", "LinkedIn", "Email"].map((name) => header.getByRole("link", { name })),
    ];
    const boxes = [];
    for (const item of items) {
      await expectWithin(item, screen(page), "a header item");
      boxes.push((await item.boundingBox())!);
    }
    for (let i = 1; i < boxes.length; i++) {
      expect(boxes[i - 1].x + boxes[i - 1].width, "header items overlapping").toBeLessThan(boxes[i].x);
    }
  });
});

test.describe("the demos inside the hub, on a phone", { tag: "@demos" }, () => {
  test("BarberShop: the site, its menu and the booking flow fit the window", async ({ page }) => {
    const { frame } = await openDemo(page, "barbershop");
    const site = () => demoFrame(page, "barbershop");
    const bounds = await demoBounds(page);

    await expect(frame.getByRole("heading", { level: 1 })).toBeVisible();
    await expectNoSidewaysScroll(site(), "the BarberShop landing page");

    // The demo logins: a pill on a phone, opening a panel that must fit too.
    const panel = await openDemoLogins(frame);
    await expectWithin(panel, bounds, "the demo logins panel");
    await frame.getByRole("button", { name: "Hide demo logins" }).click();
    await expect(panel).toBeHidden();

    // A phone gets the menu button, and the menu takes the visitor to booking.
    await frame.getByRole("button", { name: "Open menu" }).click();
    await frame.getByRole("link", { name: "Book", exact: true }).first().click();
    await expect(frame.getByRole("heading", { name: "Book an Appointment" })).toBeVisible();
    await expectNoSidewaysScroll(site(), "the booking page");

    const firstService = frame.getByText("Classic Haircut", { exact: true }).first();
    await expect(firstService).toBeVisible();
    await expectWithin(firstService, bounds, "a service card");

    await snapshot(page, "barbershop-booking");
  });

  test("BarberShop: the admin dashboard fits, signed in from the demo panel", async ({ page }) => {
    const { frame } = await openDemo(page, "barbershop");
    const site = () => demoFrame(page, "barbershop");

    const panel = await openDemoLogins(frame);
    // The first login listed is the admin.
    await panel.getByRole("button", { name: "Sign in" }).first().click();
    await expect.poll(() => new URL(site().url()).pathname, { timeout: 20_000 }).toMatch(/\/admin/);
    await expect(frame.getByRole("heading", { name: "Dashboard" })).toBeVisible();

    // Wide tables and charts may scroll inside their own boxes; the page may not.
    await expectNoSidewaysScroll(site(), "the admin dashboard");
    await snapshot(page, "barbershop-admin");
  });

  test("Pharmacy: the storefront, its menu, an offer and the cart fit the window", async ({ page }) => {
    const { frame } = await openDemo(page, "pharmacy");
    const site = () => demoFrame(page, "pharmacy");
    const bounds = await demoBounds(page);

    const firstAdd = frame.getByRole("button", { name: "Add", exact: true }).first();
    await expect(firstAdd).toBeVisible();
    await expectNoSidewaysScroll(site(), "the storefront");

    const card = frame.locator(".card").filter({ has: firstAdd }).first();
    await expectWithin(card, bounds, "an offer card");
    await snapshot(page, "pharmacy-storefront");

    await firstAdd.click();
    const cart = frame.getByRole("link", { name: /^Cart, 1 item/ });
    await expect(cart).toBeVisible();
    await expectWithin(cart, bounds, "the floating cart button");

    await cart.click();
    await expect.poll(() => new URL(site().url()).pathname).toBe("/cart");
    await expectNoSidewaysScroll(site(), "the cart");
    await snapshot(page, "pharmacy-cart");

    // The collapsed menu opens on a phone and leads back to the offers.
    await frame.getByRole("button", { name: "Menu" }).click();
    await frame.getByRole("link", { name: "Home", exact: true }).click();
    await expect.poll(() => new URL(site().url()).pathname).toBe("/");
  });
});
