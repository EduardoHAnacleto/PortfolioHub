import { readFileSync } from "node:fs";
import { expect, test, type FrameLocator, type Locator, type Page } from "@playwright/test";
import { api, demoFrame, openDemo, unique } from "./support/hub";
import {
  PHARMACY_API,
  WEEKDAYS,
  activeOffers,
  alertDate,
  archiveOffer,
  categories,
  click,
  createOffer,
  displayDate,
  expectGridToMatch,
  expectImageLoaded,
  expectOnStorefront,
  gridOffers,
  heroPromises,
  isSearchFor,
  isoDate,
  lookAt,
  momentOn,
  money,
  moreFilters,
  newHubPage,
  offerById,
  offerCard,
  offerCards,
  percent,
  pinHolidays,
  png,
  refetch,
  reloadDemo,
  reloadHub,
  searchStorefront,
  shownDate,
  storeSettings,
  storefrontResults,
  trackSession,
  type Category,
  type Offer,
  type StoreSettings,
} from "./support/pharmacy";

// The Pharmacy Storefront demo, used the way a recruiter uses it: inside the
// hub's demo window, as a shopper first and then as the shop's admin through
// the public demo account.
//
// The demo is shared and resets every few hours, so nothing here depends on
// seed counts: expectations are read from the API at the moment of asserting,
// and everything a test creates carries a unique() name and is archived or
// deleted at the end.
//
// There is no real-time channel any more: the public reads are cacheable
// (`Cache-Control: public, max-age=15, s-maxage=45`), and a change shows on the
// storefront's next read — possibly a browser-cached copy up to 15 s old. Tests
// that look for a change on the storefront poll for it (expectOnStorefront).
//
// Tests marked test.fail() describe what the demo should do and currently does
// not; each one names the bug. Remove the mark once the bug is fixed.

// Bootstrap turns on smooth scrolling unless the visitor prefers reduced motion;
// instant scrolls keep clicks inside the frame on target. (The demo's card hover
// animation ignores the preference; click() in support/pharmacy.ts handles it.)
test.use({ contextOptions: { reducedMotion: "reduce" } });

const nav = (frame: FrameLocator) => frame.getByRole("navigation");

/**
 * The bar's links. "Cart" carries its count once the cart has items ("Cart 3
 * items in cart"); "Log in" becomes "Admin" for a signed-in shopkeeper.
 */
async function goTo(frame: FrameLocator, link: "Home" | "Cart" | "Contact" | "Admin" | "Log in") {
  const name = link === "Cart" ? /^Cart( |$)/ : link;
  await click(nav(frame).getByRole("link", { name, exact: true }));
}

/** The floating cart button in the bottom-right corner. */
const floatingCart = (frame: FrameLocator) => frame.locator(".floating-actions a.cart-float");

/** A Bootstrap card of the demo, by its heading. */
const card = (frame: FrameLocator, title: string): Locator =>
  frame.locator(".card").filter({ has: frame.getByRole("heading", { name: title, exact: true }) });

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** A summary line such as "Products $30.98", whatever the spacing. */
const line = (...parts: string[]) => new RegExp(`^\\s*${parts.map(escape).join("\\s*")}\\s*$`);

const timeZone = () => test.info().project.use.timezoneId ?? "Pacific/Auckland";

const PUBLIC_READ_CACHE = "public, max-age=15, s-maxage=45";

// =====================================================================
// STOREFRONT
// =====================================================================

test.describe("storefront in the hub", () => {
  test("shows the shop and its offers, priced in NZD, with images that load", async ({ page }) => {
    const { frame, context } = await openDemo(page, "pharmacy");
    const settings = await storeSettings(page);

    // The shop the API describes, not a default.
    expect(settings.currency).toBe("NZD");
    await expect(nav(frame).getByRole("link", { name: settings.storeName })).toBeVisible();
    await expect.poll(() => context().title()).toContain(settings.storeName);

    await expectGridToMatch(page, frame, {});
    const first = await activeOffers(page);
    const offers = first.items;
    expect(offers.length).toBeGreaterThan(0);

    // How many there are in all, from the API's own count.
    await expect(frame.locator(".results-count")).toHaveText(
      new RegExp(`^\\s*${first.totalItems} offers?(\\s|$)`),
    );

    // Search engines read the same offers, in the shop's currency.
    const jsonLd = JSON.parse((await frame.locator('script[type="application/ld+json"]').first().textContent()) ?? "{}");
    expect(jsonLd["@type"]).toBe("ItemList");
    expect(jsonLd.itemListElement.map((e: { item: { name: string } }) => e.item.name)).toEqual(offers.map((o) => o.name));
    expect(new Set(jsonLd.itemListElement.map((e: { item: { offers: { priceCurrency: string } } }) => e.item.offers.priceCurrency))).toEqual(
      new Set(["NZD"]),
    );

    for (const offer of offers) {
      const shown = offerCard(frame, offer.id);

      await expect(shown.getByRole("heading", { name: offer.name, exact: true })).toBeVisible();
      if (offer.priceBefore) {
        await expect(shown.locator(".fw-bold")).toHaveText(money(offer.price, settings));
        await expect(shown.locator(".text-decoration-line-through")).toHaveText(money(offer.priceBefore, settings));
      } else {
        await expect(shown).toContainText(money(offer.price, settings));
      }
      await expect(shown).toContainText(`Valid until ${shownDate(offer.dateEnd, settings.locale, timeZone())}`);

      // Images come from the API, which serves them in the demo.
      expect(offer.imageUrl.startsWith(`${PHARMACY_API}/`), offer.imageUrl).toBe(true);
      const image = shown.getByRole("img", { name: `Photo of ${offer.name}`, exact: true });
      await expect(image).toHaveAttribute("src", offer.imageUrl);
      await expectImageLoaded(image);
    }
  });

  test("the hero carries the shop's branding: name, tagline, promises, picture and colour", async ({ page }) => {
    const { frame } = await openDemo(page, "pharmacy");
    const settings = await storeSettings(page);
    const hero = frame.locator("header.hero");

    // The shop's name has a line of its own wherever there is room (768 px and
    // up; the demo window is wider), above the page's title.
    await expect(hero.locator(".hero-brand")).toBeVisible();
    await expect(hero.locator(".hero-brand")).toHaveText(settings.storeName);
    await expect(hero.getByRole("heading", { level: 1 })).toHaveText("This week’s offers");
    await expect(hero.locator(".hero-sub")).toHaveText(
      settings.tagline?.trim() || "Order on WhatsApp and collect today, or have it delivered.",
    );

    // What it promises comes from its settings: pick-up, delivery, the minimum.
    await expect(hero.getByRole("list", { name: "What this shop offers" }).getByRole("listitem")).toHaveText(
      heroPromises(settings),
    );

    // The shop's own picture, or the built-in placeholder while it has none.
    // Decorative: the name is right beside it.
    const picture = hero.locator("img.hero-image");
    await expect(picture).toHaveAttribute("alt", "");
    await expect(picture).toHaveAttribute("src", settings.heroImageUrl ? settings.heroImageUrl : /^data:image\/svg\+xml/);
    await expectImageLoaded(picture);

    // Painted in the shop's colour, which the hero's background is built on.
    const brand = await demoFrame(page, "pharmacy").evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue("--brand-primary").trim(),
    );
    expect(brand.toLowerCase()).toBe(settings.primaryColor.toLowerCase());
  });

  test("navigation: boxed links, a Log in button that stays put, floating cart and WhatsApp", async ({ page }) => {
    const { frame } = await openDemo(page, "pharmacy");
    const settings = await storeSettings(page);
    const bar = nav(frame);

    // Three boxed links, each a thumb-sized target, the current page marked.
    const links = ["Home", "Cart", "Contact"].map((name) => bar.getByRole("link", { name, exact: true }));
    await expect(bar.getByRole("listitem")).toHaveText(["Home", "Cart", "Contact"]);
    for (const link of links) expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await expect(links[0]).toHaveAttribute("aria-current", "page");
    await expect(links[2]).not.toHaveAttribute("aria-current", "page");

    // The shopkeeper's way in is a button at the bar's right end, beside the
    // day/night switch — not one of the menu's links.
    const login = bar.getByRole("link", { name: "Log in", exact: true });
    await expect(login).toHaveAttribute("href", "/login");
    await expect(bar.getByRole("listitem").filter({ has: login })).toHaveCount(0);
    expect((await login.boundingBox())!.x).toBeGreaterThan((await links[2].boundingBox())!.x);
    await expect(bar.getByRole("button", { name: "Night mode" })).toBeVisible();

    // The cart and WhatsApp float in the corner, however far the page scrolls.
    const whatsApp = frame.locator(".floating-actions").getByRole("link", { name: "Chat on WhatsApp", exact: true });
    await expect(floatingCart(frame)).toHaveAccessibleName("Cart");
    await expect(floatingCart(frame)).toHaveAttribute("href", "/cart");
    await expect(whatsApp).toHaveAttribute("href", new RegExp(`^https://wa\\.me/${settings.whatsAppNumber}\\?text=`));
    await expect(whatsApp).toHaveAttribute("target", "_blank");

    await page.evaluate(() => window.scrollTo(0, 0));
    await demoFrame(page, "pharmacy").evaluate(() =>
      window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" }),
    );
    await expect(frame.getByRole("contentinfo")).toBeInViewport();
    await expect(floatingCart(frame)).toBeInViewport();
    await expect(whatsApp).toBeInViewport();

    await click(login);
    await expect(frame.getByRole("heading", { name: "Admin sign-in" })).toBeVisible();
    await expect(login).toBeVisible();
  });

  test("day and night: the visitor's choice is kept across a reload, and nothing before it", async ({ page }) => {
    const { frame } = await openDemo(page, "pharmacy");
    const demo = () => demoFrame(page, "pharmacy");
    const look = () =>
      demo().evaluate(() => ({
        theme: document.documentElement.getAttribute("data-bs-theme"),
        background: getComputedStyle(document.body).backgroundColor,
      }));
    const themeCookie = async () =>
      (await page.context().cookies(new URL(demo().url()).origin)).find((c) => c.name === "storefront_theme");
    const toggle = nav(frame).getByRole("button", { name: "Night mode" });

    // A first visit is day, and no cookie is written until there is a choice.
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
    await expect(toggle).toHaveAttribute("title", "Switch to night mode");
    const day = await look();
    expect(day.theme).toBe("light");
    expect(await themeCookie()).toBeUndefined();

    await click(toggle);
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    await expect(toggle).toHaveAttribute("title", "Switch to day mode");
    const night = await look();
    expect(night.theme).toBe("dark");
    expect(night.background).not.toBe(day.background);

    // Kept in a cookie of the storefront's own, for 400 days.
    const saved = await themeCookie();
    expect(saved?.value).toBe("dark");
    expect(Math.abs(saved!.expires - (Date.now() / 1000 + 400 * 24 * 3600))).toBeLessThan(600);

    await reloadHub(page);
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    expect(await look()).toEqual(night);

    // Back to day is a choice too, and is kept as one.
    await click(toggle);
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
    expect((await themeCookie())?.value).toBe("light");

    await reloadHub(page);
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
    expect(await look()).toEqual(day);
  });

  test("search narrows the grid to offers whose name matches", async ({ page }) => {
    const { frame } = await openDemo(page, "pharmacy");
    await expectGridToMatch(page, frame, {});

    // A word from a live offer, written as it is in the name.
    const all = (await activeOffers(page, {}, 50)).items;
    const target = all[0];
    const term = target.name.split(" ")[0];

    // Nothing to clear until something is filtered.
    const clear = frame.getByRole("button", { name: "Clear" });
    await expect(clear).toHaveCount(0);

    const search = frame.getByRole("searchbox", { name: "Search" });
    await search.fill(term);
    await expectGridToMatch(page, frame, { search: term });

    const names = (await gridOffers(frame)).map((o) => o.name);
    expect(names).toContain(target.name);
    for (const name of names) expect(name).toContain(term);

    // Nothing matches: the grid says so, and Clear brings everything back.
    await search.fill(unique("Nothing"));
    await expect(frame.getByText("No offers match those filters.")).toBeVisible();
    await expect(offerCards(frame)).toHaveCount(0);

    await click(clear);
    await expect(search).toHaveValue("");
    await expectGridToMatch(page, frame, {});
    await expect(clear).toHaveCount(0);
  });

  // BUG (demo only): the search is case-sensitive. PromotionService.ApplyFilter
  // uses Name.Contains(term), which EF Core InMemory — the Portfolio database —
  // runs as an ordinal comparison (MySQL's collation hides it in production).
  // Typing "vitamin" finds nothing while "Vitamin" finds two offers.
  test("search ignores letter case", async ({ page }) => {
    test.fail(true, "Storefront search is case-sensitive in the demo (InMemory Contains)");

    const { frame } = await openDemo(page, "pharmacy");
    await expectGridToMatch(page, frame, {});

    const all = (await activeOffers(page, {}, 50)).items;
    const word = all.map((o) => o.name.split(" ")[0]).find((w) => w !== w.toLowerCase());
    test.skip(!word, "no live offer name has a capital letter to lower-case");

    const term = word!.toLowerCase();
    const expected = all.filter((o) => o.name.toLowerCase().includes(term)).map((o) => o.name);

    await frame.getByRole("searchbox", { name: "Search" }).fill(term);
    await expect(offerCards(frame).locator("h5")).toHaveText(expected.slice(0, 12), { timeout: 5_000 });
  });

  test("the category chips show only that category's offers", async ({ page }) => {
    const { frame } = await openDemo(page, "pharmacy");

    const all = (await activeOffers(page, {}, 50)).items;
    const shopCategories = await categories(page);

    // A row of chips, "All" pressed to begin with.
    const chips = frame.getByRole("group", { name: "Category" }).getByRole("button");
    await expect(chips).toHaveText(["All", ...shopCategories.map((c) => c.name)]);
    await expect(chips.first()).toHaveAttribute("aria-pressed", "true");

    // One holding some, but not all, of the live offers.
    const category = shopCategories.find((c) => {
      const count = all.filter((o) => o.categoryId === c.id).length;
      return count > 0 && count < all.length;
    });
    expect(category, "a category with some of the live offers").toBeDefined();

    const chip = frame.getByRole("group", { name: "Category" }).getByRole("button", { name: category!.name, exact: true });
    await click(chip);
    await expect(chip).toHaveAttribute("aria-pressed", "true");
    await expect(chips.first()).toHaveAttribute("aria-pressed", "false");
    await expectGridToMatch(page, frame, { categoryId: category!.id });

    const inCategory = new Set(all.filter((o) => o.categoryId === category!.id).map((o) => o.id));
    const shown = await gridOffers(frame);
    expect(shown.length).toBe(Math.min(12, inCategory.size));
    for (const offer of shown) expect(inCategory.has(offer.id), `${offer.name} is in ${category!.name}`).toBe(true);

    // "All" lifts it.
    await click(chips.first());
    await expect(chips.first()).toHaveAttribute("aria-pressed", "true");
    await expectGridToMatch(page, frame, {});
  });

  // Used to throw "x.trim is not a function" on Apply (v-model casts a number box to a number); it applies by itself now.
  test("the price range keeps the grid within it", async ({ page }) => {
    const { frame } = await openDemo(page, "pharmacy");

    const all = (await activeOffers(page, { sort: "priceAsc" }, 50)).items;
    const prices = [...new Set(all.map((o) => o.price))].sort((a, b) => a - b);
    test.skip(prices.length < 3, "needs three different live prices");

    // Leaves out the cheapest and the dearest offers.
    const min = prices[1];
    const max = prices[prices.length - 2];

    // Behind "More filters", and applied as it is typed: there is no Apply button.
    await moreFilters(frame);
    await expect(frame.getByRole("button", { name: "Apply" })).toHaveCount(0);
    await frame.getByLabel("Min price").fill(String(min));
    await frame.getByLabel("Max price").fill(String(max));

    await expectGridToMatch(page, frame, { minPrice: min, maxPrice: max });

    const priceOf = new Map(all.map((o) => [o.id, o.price]));
    const shown = await gridOffers(frame);
    expect(shown.length).toBeGreaterThan(0);
    for (const offer of shown) {
      expect(priceOf.get(offer.id)).toBeGreaterThanOrEqual(min);
      expect(priceOf.get(offer.id)).toBeLessThanOrEqual(max);
    }
    expect(shown.map((o) => o.id)).not.toContain(all[0].id);
    expect(shown.map((o) => o.id)).not.toContain(all[all.length - 1].id);

    // Clear empties the boxes and folds the disclosure away again.
    await click(frame.getByRole("button", { name: "Clear" }));
    await expectGridToMatch(page, frame, {});
    await expect(frame.locator("details", { has: frame.getByText("More filters", { exact: true }) })).toHaveJSProperty(
      "open",
      false,
    );
  });

  test("sorts by lowest and highest price, name, newest and ending soon", async ({ page }) => {
    const { frame } = await openDemo(page, "pharmacy");

    await moreFilters(frame);
    const sort = frame.getByRole("combobox", { name: "Sort" });
    await expect(sort.locator("option")).toHaveText(["Ending soon", "Lowest price", "Highest price", "Newest", "Name"]);

    const byId = new Map((await activeOffers(page, {}, 50)).items.map((o) => [o.id, o]));
    const nonDecreasing = (values: (number | string)[]) => values.every((v, i) => i === 0 || values[i - 1] <= v);
    // The API orders its DateTimes as stored, some with a zone suffix and some
    // without, so compare them the same way: to the second, suffix ignored.
    const instant = (value: string) => Date.parse(`${value.slice(0, 19)}Z`);

    const orders: { label: string; value: "priceAsc" | "priceDesc" | "name" | "newest" | "endingSoon"; key: (o: Offer) => number | string }[] = [
      { label: "Lowest price", value: "priceAsc", key: (o: Offer) => o.price },
      { label: "Highest price", value: "priceDesc", key: (o: Offer) => -o.price },
      { label: "Name", value: "name", key: (o: Offer) => o.name[0].toUpperCase() },
      { label: "Newest", value: "newest", key: (o: Offer) => -instant(o.createdAt) },
      { label: "Ending soon", value: "endingSoon", key: (o: Offer) => instant(o.dateEnd) },
    ];

    for (const order of orders) {
      await sort.selectOption({ label: order.label });
      await expectGridToMatch(page, frame, { sort: order.value });

      const shown = (await gridOffers(frame)).map((o) => byId.get(o.id)!);
      expect(nonDecreasing(shown.map(order.key)), `grid sorted by ${order.label}`).toBe(true);
    }
  });

  test("contact page: the shop's hours, and whether it is open now", async ({ page }) => {
    await openDemo(page, "pharmacy");
    const settings = await storeSettings(page);

    // A Tuesday with no public holiday anywhere in New Zealand.
    const day = "2026-11-24";
    const open = momentOn(settings, day, true);
    const closed = momentOn(settings, day, false);
    test.skip(!open || !closed, "the shop publishes no Tuesday hours");

    await pinHolidays(page);
    await page.clock.setFixedTime(open!);
    const { frame } = await openDemo(page, "pharmacy");

    await goTo(frame, "Contact");
    await expect(frame.getByRole("heading", { name: "Contact" })).toBeVisible();

    const hours = frame.locator("li", { hasText: "Opening hours:" });
    for (const [index, weekday] of WEEKDAYS.entries()) {
      const ranges = settings.openingHours[String(index + 1)] ?? [];
      const label = ranges.length > 0 ? ranges.map((r) => `${r.open} – ${r.close}`).join(", ") : "Closed";
      await expect(hours).toContainText(`${weekday}: ${label}`);
    }

    const status = frame.locator("li", { hasText: "Status:" }).locator(".badge");
    await expect(status).toHaveText("Open now");

    if (settings.address) {
      await expect(frame.locator("li", { hasText: "Address:" })).toContainText(
        [settings.address, settings.city].filter(Boolean).join(" - "),
      );
    }
    if (settings.email) {
      await expect(frame.getByRole("link", { name: settings.email })).toHaveAttribute("href", `mailto:${settings.email}`);
    }

    // Outside its hours, the same day.
    await page.clock.setFixedTime(closed!);
    await goTo(frame, "Home");
    await goTo(frame, "Contact");
    await expect(status).toHaveText("Closed now");

    // A national public holiday closes the shop, and the page says which.
    const christmas = momentOn(settings, "2026-12-25", true);
    if (christmas) {
      await page.clock.setFixedTime(christmas);
      await goTo(frame, "Home");
      await goTo(frame, "Contact");
      await expect(status).toHaveText("Closed now");
      await expect(frame.locator("li", { hasText: "Status:" })).toContainText("Public holiday (Christmas Day)");
    }
  });

  // BUG: ContactInfo.vue closes the shop on every holiday Nager.Date lists for
  // the country, including other regions' anniversary days (global: false,
  // counties: [...]). On Monday 30 Nov 2026 — Chatham Islands and Westland
  // Anniversary Day — the Wellington shop reads "Closed now" all day; the same
  // happens on ten other regional days a year (Auckland, Canterbury, Otago...).
  test("contact page: another region's anniversary day does not close the shop", async ({ page }) => {
    test.fail(true, "Contact page treats other regions' anniversary days as closures");

    await openDemo(page, "pharmacy");
    const settings = await storeSettings(page);

    const moment = momentOn(settings, "2026-11-30", true);
    test.skip(!moment, "the shop publishes no Monday hours");

    await pinHolidays(page);
    await page.clock.setFixedTime(moment!);
    const { frame } = await openDemo(page, "pharmacy");

    await goTo(frame, "Contact");
    await expect(frame.locator("li", { hasText: "Status:" }).locator(".badge")).toHaveText("Open now", { timeout: 5_000 });
  });

  test("About & Privacy: who the shop is, how to order, and what stays in the browser", async ({ page }) => {
    const { frame } = await openDemo(page, "pharmacy");
    const settings = await storeSettings(page);

    await click(frame.getByRole("contentinfo").getByRole("link", { name: "About & Privacy" }));
    await expect.poll(() => new URL(demoFrame(page, "pharmacy").url()).pathname).toBe("/about");
    await expect(frame.getByRole("heading", { level: 2, name: "About & Privacy" })).toBeVisible();

    // The shop, from its own settings: only what it has filled in.
    const about = frame.getByRole("region", { name: "About the shop", exact: true });
    await expect(about.getByText(settings.storeName, { exact: true })).toBeVisible();
    for (const text of [settings.tagline, settings.footerText]) {
      if (text) await expect(about.getByText(text, { exact: true })).toBeVisible();
    }

    const manager =
      settings.technicalManagerName && settings.technicalManagerLicense
        ? `${settings.technicalManagerName} — ${settings.technicalManagerLicense}`
        : settings.technicalManagerName;
    const facts = (
      [
        ["Address", [settings.address, settings.city].filter(Boolean).join(" · ")],
        ["Phone", settings.phone],
        ["Email", settings.email],
        ["Company number", settings.businessNumber],
        ["Responsible pharmacist", manager],
      ] as const
    ).filter(([, value]) => Boolean(value));
    await expect(about.getByRole("term")).toHaveText(facts.map(([label]) => label));
    await expect(about.getByRole("definition")).toHaveText(facts.map(([, value]) => value as string));

    // How to order, with only the ways this shop hands an order over.
    const fulfilment =
      settings.pickupEnabled && !settings.deliveryEnabled
        ? "In the cart, check your items: orders are picked up in store."
        : settings.deliveryEnabled && !settings.pickupEnabled
          ? "In the cart, check your items: orders are delivered to your address."
          : "In the cart, choose between picking up in store and delivery.";
    await expect(about.getByRole("heading", { level: 4, name: "How to order" })).toBeVisible();
    await expect(about.getByRole("listitem")).toHaveText([
      "Pick the offers you want and add them to your cart.",
      fulfilment,
      "Enter your name and how you will pay — and your address, for a delivery.",
      "Confirm: the order goes to the shop, ready, by WhatsApp, and the rest is arranged there.",
    ]);

    // Its privacy statement, night mode's cookie included.
    const privacy = frame.getByRole("region", { name: "Privacy", exact: true });
    await expect(privacy.getByRole("heading", { level: 4 })).toHaveText([
      "What never leaves your browser",
      "What the shop records",
      "Usage measurement",
      "Cart",
      "Night mode",
      "Questions",
    ]);
    await expect(privacy.getByText("None of it is sent to or stored by the shop", { exact: false })).toBeVisible();
    await expect(privacy.getByText('a cookie named "storefront_theme"', { exact: false })).toBeVisible();

    // The page's old address still answers, with the same page.
    const demo = demoFrame(page, "pharmacy");
    await demo.goto(new URL("/privacy", demo.url()).toString());
    await expect(frame.getByRole("heading", { level: 2, name: "About & Privacy" })).toBeVisible();
    await expect(privacy.getByRole("heading", { level: 3, name: "Privacy" })).toBeVisible();

    await click(frame.getByRole("main").getByRole("link", { name: "Contact" }));
    await expect(frame.getByRole("heading", { name: "Contact" })).toBeVisible();
  });
});

// =====================================================================
// CART AND CHECKOUT — one shopper, one cart, one order
// =====================================================================

test.describe.serial("cart and checkout", () => {
  let page: Page;
  let frame: FrameLocator;
  let settings: StoreSettings;

  // The cart built by the first test and ordered by the second.
  const lines: { offer: Offer; quantity: number }[] = [];
  const productsTotal = () => lines.reduce((sum, l) => sum + l.offer.price * l.quantity, 0);

  let hubUrl: string;
  const popups: string[] = [];
  const whatsAppRequests: string[] = [];

  test.beforeAll(async ({ browser }, testInfo) => {
    page = await newHubPage(browser, testInfo);
    ({ frame } = await openDemo(page, "pharmacy"));
    settings = await storeSettings(page);
    hubUrl = page.url();

    page.context().on("page", (p) => popups.push(p.url()));
    page.on("request", (r) => {
      if (/wa\.me|whatsapp\.com/.test(r.url())) whatsAppRequests.push(r.url());
    });
  });

  test.afterAll(async () => {
    await page?.context().close();
  });

  const cartRow = (name: string) =>
    frame.getByRole("main").locator(".border-bottom").filter({ has: frame.getByRole("heading", { name, exact: true }) });

  test("cart: add offers, the floating count, quantities, NZD totals, pick-up or delivery by the shop's rules", async () => {
    const cheapest = (await activeOffers(page, { sort: "priceAsc" }, 50)).items;
    expect(cheapest.length).toBeGreaterThanOrEqual(3);
    const [a, b, c] = cheapest;

    await moreFilters(frame);
    await frame.getByRole("combobox", { name: "Sort" }).selectOption({ label: "Lowest price" });
    await expectGridToMatch(page, frame, { sort: "priceAsc" });

    for (const offer of [a, b, c]) await click(offerCard(frame, offer.id).getByRole("button", { name: "Add" }));

    // The count on the floating cart and in the bar, and in words for a screen reader.
    await expect(floatingCart(frame).locator(".floating-count")).toHaveText("3");
    await expect(floatingCart(frame)).toHaveAccessibleName("Cart, 3 items in cart");
    await expect(nav(frame).locator(".cart-count")).toHaveText("3");
    await expect(nav(frame).locator(".cart-count")).toHaveAttribute("aria-label", "3 items in cart");

    // The floating button leads to the cart, and is left out there; WhatsApp stays.
    await click(floatingCart(frame));
    await expect(frame.getByRole("heading", { name: "My cart" })).toBeVisible();
    await expect(floatingCart(frame)).toHaveCount(0);
    await expect(frame.locator(".floating-actions").getByRole("link", { name: "Chat on WhatsApp" })).toBeVisible();

    for (const offer of [a, b, c]) {
      await expect(cartRow(offer.name)).toContainText(money(offer.price, settings));
      await expect(cartRow(offer.name).locator("span.mx-2")).toHaveText("1");
    }

    // Quantities go up, down, never below one.
    const rowA = cartRow(a.name);
    await click(rowA.getByRole("button", { name: "Increase quantity" }));
    await click(rowA.getByRole("button", { name: "Increase quantity" }));
    await expect(rowA.locator("span.mx-2")).toHaveText("3");
    await expect(rowA.locator("strong")).toHaveText(money(a.price * 3, settings));
    await expect(nav(frame).locator(".cart-count")).toHaveText("5");

    await click(rowA.getByRole("button", { name: "Decrease quantity" }));
    await click(rowA.getByRole("button", { name: "Decrease quantity" }));
    await click(rowA.getByRole("button", { name: "Decrease quantity" }));
    await expect(rowA.locator("span.mx-2")).toHaveText("1");

    // Removing a line takes it out of the totals.
    await click(cartRow(c.name).getByRole("button", { name: "Remove" }));
    await expect(cartRow(c.name)).toHaveCount(0);
    await expect(nav(frame).locator(".cart-count")).toHaveText("2");
    lines.push({ offer: a, quantity: 1 }, { offer: b, quantity: 1 });

    const summary = card(frame, "Summary");
    const summaryLines = summary.locator("div.d-flex.justify-content-between");
    const fulfilment = frame.getByLabel("Fulfilment");

    await expect(fulfilment.locator("option")).toHaveText(
      [settings.pickupEnabled && "Pick-up in store", settings.deliveryEnabled && "Delivery"].filter(Boolean) as string[],
    );
    test.skip(!settings.pickupEnabled || !settings.deliveryEnabled, "the shop does not offer both pick-up and delivery");

    // Pick-up: no fee.
    await expect(fulfilment).toHaveValue("pickup");
    await expect(summaryLines).toHaveText([
      line("Products", money(productsTotal(), settings)),
      line("Total", money(productsTotal(), settings)),
    ]);

    // Delivery below the shop's minimum: refused, and the page says why.
    await fulfilment.selectOption("delivery");
    if (productsTotal() < settings.minDeliveryTotal) {
      await expect(summary.getByText(`Minimum order for delivery: ${money(settings.minDeliveryTotal, settings)}`)).toBeVisible();
      await expect(summary.getByRole("link", { name: "Continue" })).toHaveClass(/disabled/);
      await expect(summaryLines).toHaveText([
        line("Products", money(productsTotal(), settings)),
        line("Total", money(productsTotal(), settings)),
      ]);
    }

    // Enough in the cart: the shop's delivery fee is added.
    while (productsTotal() < settings.minDeliveryTotal) {
      await click(rowA.getByRole("button", { name: "Increase quantity" }));
      lines[0].quantity++;
      await expect(rowA.locator("span.mx-2")).toHaveText(String(lines[0].quantity));
    }

    await expect(summary.getByText(/Minimum order for delivery/)).toHaveCount(0);
    await expect(summaryLines).toHaveText([
      line("Products", money(productsTotal(), settings)),
      line("Delivery", money(settings.deliveryFee, settings)),
      line("Total", money(productsTotal() + settings.deliveryFee, settings)),
    ]);
    await expect(summary.getByRole("link", { name: "Continue" })).not.toHaveClass(/disabled/);
  });

  test("checkout: the demo shows the WhatsApp message instead of sending it, and records the order", async () => {
    const total = productsTotal() + settings.deliveryFee;
    const city = settings.deliveryCities[settings.deliveryCities.length - 1];
    const itemCount = lines.reduce((sum, l) => sum + l.quantity, 0);

    await click(card(frame, "Summary").getByRole("link", { name: "Continue" }));
    await expect(frame.getByRole("heading", { name: "Checkout" })).toBeVisible();

    // Back on the checkout, the floating cart is the way back to change a quantity.
    await expect(floatingCart(frame).locator(".floating-count")).toHaveText(String(itemCount));

    const summary = card(frame, "Order summary");
    await expect(summary.locator("li")).toHaveText(lines.map((l) => `${l.offer.name} ×${l.quantity}`));
    await expect(summary).toContainText(money(total, settings));

    // The fields this shop asks for, and no others.
    await expect(frame.getByLabel("Tax ID")).toHaveCount(settings.collectTaxId ? 1 : 0);
    await expect(frame.getByLabel("Postcode")).toHaveCount(settings.collectPostalCode ? 1 : 0);

    // Nothing filled in: nothing is sent.
    await click(frame.getByRole("button", { name: "Place order" }));
    await expect(frame.getByText("Enter a valid name")).toBeVisible();
    await expect(frame.getByText("Please choose a valid payment method.")).toBeVisible();
    if (settings.deliveryCities.length > 1) await expect(frame.getByText("We do not deliver to this city.")).toBeVisible();
    await expect(frame.getByRole("dialog")).toHaveCount(0);

    // Two selects share the visible label "Payment method", hence the ids.
    await frame.locator("#payment-method").selectOption({ label: "On delivery" });
    await frame.locator("#delivery-payment").selectOption({ label: "Cash" });
    await frame.getByLabel("Change needed for how much?").fill("100");

    await frame.getByLabel("Full name").fill("Aroha Fictional-Customer");
    await frame.getByLabel("Street", { exact: true }).fill("12 Example Street");
    await frame.getByLabel("Number", { exact: true }).fill("12");
    await frame.getByLabel("Suburb").fill("Te Aro");
    if (settings.deliveryCities.length > 1) await frame.getByLabel("City", { exact: true }).selectOption(city);
    if (settings.collectPostalCode) await frame.getByLabel("Postcode").fill("6011");
    await frame.getByLabel("Additional details").fill("Ring the bell twice");

    await click(frame.getByRole("button", { name: "Place order" }));
    const confirm = frame.getByRole("dialog", { name: "Place order" });
    await expect(confirm).toContainText(`Total: ${money(total, settings)}`);

    const recorded = page.waitForResponse(
      (r) => r.url() === `${PHARMACY_API}/api/v1/orders` && r.request().method() === "POST",
    );
    await click(confirm.getByRole("button", { name: "Confirm" }));

    // Recorded: items, amounts and the city — and none of the customer's details.
    const response = await recorded;
    expect(response.status(), "429 means the order limit (10 per 5 min) is spent: wait and rerun").toBe(200);
    const order = (await response.json()) as { orderNumber: string; total: number };
    expect(order.total).toBeCloseTo(total, 2);

    const sent = response.request().postDataJSON();
    expect(sent).toMatchObject({ fulfillmentType: "delivery", deliveryCity: city, deliveryFee: settings.deliveryFee });
    expect(sent.items).toEqual(
      lines.map((l) => ({ promotionId: l.offer.id, name: l.offer.name, unitPrice: l.offer.price, quantity: l.quantity })),
    );
    const sentText = JSON.stringify(sent);
    for (const personal of ["Aroha", "Example Street", "Te Aro", "6011", "bell"]) expect(sentText).not.toContain(personal);

    // The message the customer would send, shown instead of opening WhatsApp.
    const handoff = frame.getByTestId("demo-handoff");
    await expect(handoff.getByRole("heading", { name: "Order recorded (demo)" })).toBeVisible();
    await expect(handoff).toContainText("The demo shows it here instead and sends nothing.");

    const message = handoff.locator("pre");
    for (const expected of [
      `*${settings.storeName}* #${order.orderNumber}`,
      "Full name: Aroha Fictional-Customer",
      "*Delivery address*",
      "Street: 12 Example Street",
      "Number: 12",
      "Suburb: Te Aro",
      `City: ${city}`,
      ...(settings.collectPostalCode ? ["Postcode: 6011"] : []),
      ...lines.map((l) => `• ${l.offer.name} x${l.quantity} — ${money(l.offer.price * l.quantity, settings)}`),
      `Payment method: On delivery (Cash) - Change needed for how much? ${money(100, settings)}`,
      `Total: ${money(total, settings)}`,
    ]) {
      await expect(message).toContainText(expected);
    }

    // Nothing left the hub: same page, the demo still on its checkout, no
    // WhatsApp tab and no request to WhatsApp.
    expect(page.url()).toBe(hubUrl);
    expect(new URL(demoFrame(page, "pharmacy").url()).pathname).toBe("/checkout");
    expect(popups).toEqual([]);
    expect(whatsAppRequests).toEqual([]);
  });

  // Used to drop "Additional details" (the address complement) from the WhatsApp message.
  test("the WhatsApp message carries the additional delivery details", async () => {
    await expect(frame.getByTestId("demo-handoff").locator("pre")).toContainText("Additional details: Ring the bell twice");
  });

  test("closing the message returns to the shop, still inside the hub", async () => {
    const handoff = frame.getByTestId("demo-handoff");
    await click(handoff.getByRole("button", { name: "Close" }).last());

    await expect(handoff).toHaveCount(0);
    await expect.poll(() => new URL(demoFrame(page, "pharmacy").url()).pathname).toBe("/");
    await expect(floatingCart(frame)).toBeVisible();
    await expect(floatingCart(frame).locator(".floating-count")).toHaveCount(0);
    await expect(nav(frame).locator(".cart-count")).toHaveCount(0);

    expect(page.url()).toBe(hubUrl);
    expect(popups).toEqual([]);
    expect(whatsAppRequests).toEqual([]);
  });

  // BUG: the cart comes back after the order. finishOrder() calls
  // cart.clearCart(), which empties the store but never writes localStorage, and
  // CartView reloads the cart from localStorage on mount — so the ordered items
  // reappear the moment the shopper opens the cart (and survive a reload for 24 h).
  test("the cart is empty after the order", async () => {
    test.fail(true, "clearCart() does not persist, so the ordered cart reappears");

    await goTo(frame, "Cart");
    await expect(frame.getByText("Your cart is empty.")).toBeVisible({ timeout: 5_000 });
  });
});

// =====================================================================
// ADMIN — one signed-in page for the whole block, and a shopper beside it
// =====================================================================

interface Funnel {
  promotionViews: number;
  addToCart: number;
  checkoutStarted: number;
  whatsAppClicks: number;
  orders: number;
  viewToCartRate: number;
  cartToCheckoutRate: number;
  checkoutToHandoffRate: number;
}

interface Sales {
  orders: number;
  revenue: number;
  averageOrderValue: number;
  pickupOrders: number;
  deliveryOrders: number;
}

interface PerformanceRow {
  promotionId: number;
  name: string;
  sourcePromotionId: number | null;
  views: number;
  addToCart: number;
  orderedQuantity: number;
  revenue: number;
  conversionRate: number;
}

interface Alert {
  kind: string;
  message: string;
  promotionId?: number | null;
}

/** The API's alert sentences in English (its en resources), any name, date or count. */
const ENGLISH_ALERT =
  /^(".+" ends on \d{2}\/\d{2}\.|".+" is past its end date and still marked as active\.|".+" has an offer price at or above the original\.|\d+ offer\(s\) with no image file in storage\.)$/;

test.describe.serial("admin, through the demo account", () => {
  // The shopkeeper's page, signed in once; it stays on the admin screens.
  let page: Page;
  let frame: FrameLocator;
  // A visitor's page, never signed in, where each change is looked for.
  let shopper: Page;
  let shopperFrame: FrameLocator;

  let settings: StoreSettings;
  let session: { token: string | null };

  // Everything created here, archived or deleted in afterAll.
  const createdOffers: number[] = [];
  const createdCategories: number[] = [];

  // The offer this block creates, and its copies.
  const offerName = unique("Offer");
  const firstPrice = 3.2;
  const editedPrice = 2.95;
  const priceBefore = 6.5;
  let firstWindow: { start: string; end: string };
  let dupWindow: { start: string; end: string };
  let reactivatedWindow: { start: string; end: string };
  let original: Offer;
  let duplicate: Offer;
  let reactivated: Offer;

  // The sign-in refused, as the API worded it.
  let refusal: { text: string; language: string | undefined };

  // Insights, before and after an order.
  let range: { from: string; to: string };
  let salesBefore: Sales;
  let funnelBefore: Funnel;
  let orderNumber: string;

  const token = () => {
    expect(session.token, "signed in").toBeTruthy();
    return session.token!;
  };

  const offersCard = () => card(frame, "Offers");
  const archivedCard = () => card(frame, "Archived");
  const offerRows = () => offersCard().locator("tbody tr").filter({ hasText: offerName });
  const windowText = (w: { start: string; end: string }) =>
    `${displayDate(w.start, settings.locale)} — ${displayDate(w.end, settings.locale)}`;

  async function openAdmin() {
    await goTo(frame, "Admin");
    await expect(frame.getByRole("heading", { name: "Promotions admin" })).toBeVisible();
  }

  /** Leaves the admin for the shop and comes back, as a shopkeeper does: the screen reads its lists again. */
  async function reopenAdmin() {
    await goTo(frame, "Home");
    await expect(frame.getByRole("heading", { name: "Promotions admin" })).toHaveCount(0);

    const listed = page.waitForResponse((r) => r.url() === `${PHARMACY_API}/api/v1/item-promotions/all`);
    await openAdmin();
    await listed;
  }

  async function openInsights() {
    const loaded = Promise.all(
      (["funnel", "promotions", "sales", "alerts"] as const).map((name) =>
        page.waitForResponse((r) => r.url().startsWith(`${PHARMACY_API}/api/v1/analytics/${name}?`) || r.url() === `${PHARMACY_API}/api/v1/analytics/${name}`),
      ),
    );
    await openAdmin();
    await click(frame.getByRole("link", { name: "Insights" }));
    await expect(frame.getByRole("heading", { name: "Insights", exact: true })).toBeVisible();

    const [funnel, performance, sales, alerts] = await Promise.all((await loaded).map((r) => r.json()));
    return { funnel: funnel as Funnel, performance: performance as PerformanceRow[], sales: sales as Sales, alerts: alerts as Alert[] };
  }

  async function categoryNames(): Promise<string[]> {
    return card(frame, "Categories")
      .locator("li.list-group-item input")
      .evaluateAll((inputs) => inputs.map((i) => (i as HTMLInputElement).value));
  }

  /** A category's row, found by the value of its (editable) name. */
  async function categoryRow(name: string): Promise<Locator> {
    await expect.poll(categoryNames).toContain(name);
    return card(frame, "Categories").locator("li.list-group-item").nth((await categoryNames()).indexOf(name));
  }

  /**
   * Re-opens the admin until its category list satisfies `check`. The list is
   * re-read through an edge-cacheable endpoint (see the BUG on the category
   * test below), so after a change it catches up within the browser's 15 s.
   */
  async function expectCategoryList(check: (names: string[]) => boolean, message: string) {
    await expect
      .poll(async () => {
        await reopenAdmin();
        return check(await categoryNames());
      }, { message, timeout: 40_000, intervals: [1_000, 2_000] })
      .toBe(true);
  }

  /** The categories as the API has them now (the admin's own, uncached list). */
  async function apiCategoryNames(): Promise<string[]> {
    const { status, body } = await api<Category[]>(page, "pharmacy", "/api/v1/categories", { token: token() });
    expect(status, "GET /categories").toBe(200);
    return body.map((c) => c.name);
  }

  test.beforeAll(async ({ browser }, testInfo) => {
    page = await newHubPage(browser, testInfo);
    session = trackSession(page);
    ({ frame } = await openDemo(page, "pharmacy"));
    settings = await storeSettings(page);

    shopper = await newHubPage(browser, testInfo);
    ({ frame: shopperFrame } = await openDemo(shopper, "pharmacy"));

    const tz = timeZone();
    firstWindow = { start: isoDate(-2, tz), end: isoDate(5, tz) };
    dupWindow = { start: isoDate(-1, tz), end: isoDate(6, tz) };
    reactivatedWindow = { start: isoDate(-1, tz), end: isoDate(4, tz) };
  });

  test.afterAll(async () => {
    await shopper?.context().close();
    if (!page) return;
    const problems: string[] = [];

    try {
      try {
        demoFrame(page, "pharmacy");
      } catch {
        await openDemo(page, "pharmacy");
      }

      // The access token lasts 15 minutes; past that, the refresh cookie.
      let bearer = session.token;
      if (bearer && (await api(page, "pharmacy", "/api/v1/auth/me", { token: bearer })).status !== 200) {
        const refreshed = await api<{ accessToken: string }>(page, "pharmacy", "/api/v1/auth/refresh", { method: "POST" });
        bearer = refreshed.status === 200 ? refreshed.body.accessToken : null;
      }

      if (bearer) {
        for (const id of createdOffers) {
          const { status } = await api(page, "pharmacy", `/api/v1/item-promotions/${id}/archive`, { method: "PATCH", token: bearer });
          if (status !== 200 && status !== 400) problems.push(`archive #${id}: ${status}`);
        }

        if (createdCategories.length > 0) {
          const { body } = await api<Category[]>(page, "pharmacy", "/api/v1/categories", { token: bearer });
          for (const id of createdCategories) {
            if (!body.some((c) => c.id === id)) continue;
            const { status } = await api(page, "pharmacy", `/api/v1/categories/${id}`, { method: "DELETE", token: bearer });
            if (status !== 204) problems.push(`delete category #${id}: ${status}`);
          }
        }

        // Revokes the refresh token: the session ends with the run.
        await api(page, "pharmacy", "/api/v1/auth/logout", { method: "POST" });
      } else if (createdOffers.length > 0 || createdCategories.length > 0) {
        problems.push("no session left to clean up with");
      }
    } finally {
      await page.context().close();
    }

    expect(problems, "clean-up").toEqual([]);
  });

  // ---------------------------------------------------------------- sign-in

  test("a wrong password is refused", async () => {
    await goTo(frame, "Log in");
    await expect(frame.getByRole("heading", { name: "Admin sign-in" })).toBeVisible();

    const credentials = frame.getByTestId("demo-credentials");
    await expect(credentials).toContainText("Username: demo");
    await expect(credentials).toContainText("Password: portfolio-demo");

    await frame.getByLabel("Username").fill("demo");
    await frame.getByLabel("Password").fill("not-the-password");

    const attempt = page.waitForResponse((r) => r.url() === `${PHARMACY_API}/api/v1/auth/login`);
    await click(frame.getByRole("button", { name: "Sign in", exact: true }));
    const response = await attempt;
    expect(response.status(), "429 means the sign-in limit (10 per 5 min) is spent: wait and rerun").toBe(401);
    refusal = { text: await response.text(), language: response.request().headers()["accept-language"] };

    await expect(frame.locator(".alert-danger")).toBeVisible();
    await expect(frame.getByLabel("Password")).toHaveValue("");
    expect(new URL(demoFrame(page, "pharmacy").url()).pathname).toBe("/login");
    await expect(nav(frame).getByRole("link", { name: "Log in", exact: true })).toBeVisible();
  });

  // Used to be hard-coded Portuguese in stores/auth.ts; the page uses auth.failed, and the API answers in the request's language.
  test("the refusal is explained in English", async () => {
    await expect(frame.locator(".alert-danger")).toHaveText("Incorrect username or password.");

    expect(refusal.language).toBe("en-NZ");
    expect(refusal.text).toBe("Incorrect username or password.");
  });

  test("the demo account button signs in to the admin", async () => {
    const signIn = page.waitForResponse((r) => r.url() === `${PHARMACY_API}/api/v1/auth/login`);
    await click(frame.getByRole("button", { name: "Sign in with the demo account" }));

    const response = await signIn;
    expect(response.status(), "429 means the sign-in limit (10 per 5 min) is spent: wait and rerun").toBe(200);
    session.token = ((await response.json()) as { accessToken: string }).accessToken;

    await expect(frame.getByRole("heading", { name: "Promotions admin" })).toBeVisible();
    expect(new URL(demoFrame(page, "pharmacy").url()).pathname).toBe("/admin");

    // The bar's button now leads straight to the admin.
    await expect(nav(frame).getByRole("link", { name: "Admin", exact: true })).toHaveAttribute("href", "/admin");
    await expect(nav(frame).getByRole("link", { name: "Log in", exact: true })).toHaveCount(0);
    await expect(frame.getByRole("button", { name: "Sign out" })).toBeVisible();

    // No floating cart or WhatsApp over the shopkeeper's forms.
    await expect(frame.locator(".floating-actions")).toHaveCount(0);
  });

  // ---------------------------------------------------------------- offers

  test("the offers table lists every current offer, priced in NZD", async () => {
    const { body: all } = await api<Offer[]>(page, "pharmacy", "/api/v1/item-promotions/all");

    await expect(offersCard().getByRole("columnheader")).toHaveText(["Name", "Price", "Validity", "Status", ""]);
    await expect(offersCard().locator("tbody tr")).toHaveCount(all.length);

    const rows = offersCard().locator("tbody tr");
    for (const [index, offer] of all.entries()) {
      await expect(rows.nth(index)).toContainText(offer.name);
      await expect(rows.nth(index).locator("td").nth(1)).toHaveText(money(offer.price, settings));
    }
  });

  // BUG: types/itemPromotion.ts maps statuses to Portuguese labels
  // (STATUS_LABELS: "Ativa", "Agendada", "Rascunho", "Expirada"), bypassing i18n,
  // so the English admin shows Portuguese in its Status column.
  test("the offers table shows each status in English", async () => {
    test.fail(true, "STATUS_LABELS are Portuguese, outside i18n");

    const { body: all } = await api<Offer[]>(page, "pharmacy", "/api/v1/item-promotions/all");
    await expect(offersCard().locator("tbody tr td:nth-child(4) .badge")).toHaveText(
      all.map((o) => o.status),
      { timeout: 2_000 },
    );
  });

  test("creates an offer with an uploaded image", async () => {
    const category = (await categories(page)).find((c) => !c.name.includes(" e2e "))!;

    await expect(frame.getByRole("heading", { name: "New offer" })).toBeVisible();
    await frame.getByLabel("Name", { exact: true }).fill(offerName);
    await frame.getByRole("combobox", { name: "Category" }).selectOption({ label: category.name });
    await frame.getByLabel("Price", { exact: true }).fill(String(firstPrice));
    await frame.getByLabel("Price before").fill(String(priceBefore));
    await frame.getByLabel("Starts").fill(firstWindow.start);
    await frame.getByLabel("Ends").fill(firstWindow.end);
    await frame.getByLabel("Image", { exact: true }).setInputFiles({ name: "offer.png", mimeType: "image/png", buffer: png() });

    // Previewed before it is sent.
    const preview = card(frame, "New offer").getByRole("img", { name: offerName });
    await expect(preview).toHaveAttribute("src", /^data:image\/png;base64,/);
    await expect(frame.getByLabel("Published")).toBeChecked();

    const saved = page.waitForResponse(
      (r) => r.url() === `${PHARMACY_API}/api/v1/item-promotions` && r.request().method() === "POST",
    );
    await click(frame.getByRole("button", { name: "Save offer" }));

    const response = await saved;
    expect(response.status()).toBe(201);
    original = (await response.json()) as Offer;
    createdOffers.push(original.id);
    expect(original).toMatchObject({ name: offerName, price: firstPrice, priceBefore, categoryId: category.id });

    await expect(offerRows()).toHaveCount(1);
    await expect(offerRows().locator("td").nth(1)).toHaveText(money(firstPrice, settings));
    await expect(offerRows().locator("td").nth(2)).toHaveText(windowText(firstWindow));

    // The form is ready for the next one.
    await expect(frame.getByLabel("Name", { exact: true })).toHaveValue("");
    await expect(preview).toHaveCount(0);
  });

  test("the new offer is on the storefront, with the uploaded image", async () => {
    await searchStorefront(shopper, shopperFrame, offerName);

    const shown = offerCard(shopperFrame, original.id);
    await expect(shown.getByRole("heading", { name: offerName, exact: true })).toBeVisible();
    await expect(shown.locator(".fw-bold")).toHaveText(money(firstPrice, settings));
    await expect(shown.locator(".text-decoration-line-through")).toHaveText(money(priceBefore, settings));
    await expect(shown).toContainText(`Valid until ${displayDate(firstWindow.end, settings.locale)}`);

    const image = shown.getByRole("img", { name: `Photo of ${offerName}`, exact: true });
    await expect(image).toHaveAttribute("src", original.imageUrl);
    await expectImageLoaded(image);
    expect(await image.evaluate((img: HTMLImageElement) => img.naturalWidth), "the 48 px PNG uploaded").toBe(48);

    // Looked at in full, which counts as a view (see "counts as viewed").
    await lookAt(shown);
  });

  let editSent: { dateStart: string; dateEnd: string };

  test("edits the offer's price, and the storefront shows it on its next load", async () => {
    await click(offerRows().getByRole("button", { name: "Edit" }));

    const form = card(frame, `Edit offer #${original.id}`);
    await expect(form).toBeVisible();
    await expect(frame.getByLabel("Name", { exact: true })).toHaveValue(offerName);
    await expect(frame.getByLabel("Price", { exact: true })).toHaveValue(String(firstPrice));

    // Its current image stays unless another is chosen, from a button rather
    // than the empty file box of a new offer.
    await expect(form.getByRole("img", { name: offerName })).toHaveAttribute("src", original.imageUrl);
    await expect(form.getByRole("button", { name: "Change image" })).toBeVisible();
    await expect(frame.getByLabel("Image", { exact: true })).toHaveCount(0);

    await frame.getByLabel("Price", { exact: true }).fill(String(editedPrice));

    const saved = page.waitForResponse(
      (r) => r.url() === `${PHARMACY_API}/api/v1/item-promotions/${original.id}` && r.request().method() === "PUT",
    );
    await click(frame.getByRole("button", { name: "Save offer" }));
    const response = await saved;
    expect(response.status()).toBe(200);
    editSent = response.request().postDataJSON();

    await expect(frame.getByRole("heading", { name: "New offer" })).toBeVisible();
    await expect(offerRows().locator("td").nth(1)).toHaveText(money(editedPrice, settings));

    await expectOnStorefront(
      shopper,
      shopperFrame,
      offerName,
      (shown) => shown.find((o) => o.id === original.id)?.price === money(editedPrice, settings),
      "the storefront shows the new price",
    );
  });

  // Used to shift the window one day earlier east of UTC: the edit form read the dates through toISOString().
  test("editing the price keeps the offer's dates", async () => {
    expect(editSent).toMatchObject({ dateStart: `${firstWindow.start}T00:00:00`, dateEnd: `${firstWindow.end}T00:00:00` });

    const after = await offerById(page, original.id);
    expect(after.price).toBe(editedPrice);
    expect(after.dateStart.slice(0, 10)).toBe(firstWindow.start);
    expect(after.dateEnd.slice(0, 10)).toBe(firstWindow.end);
    await expect(offerRows().locator("td").nth(2)).toHaveText(windowText(firstWindow));
  });

  test("duplicates the offer under a new window", async () => {
    const duplicateButton = offerRows().getByRole("button", { name: "Duplicate" });
    await expect(duplicateButton).toBeDisabled();
    await expect(duplicateButton).toHaveAttribute("title", "Set the window before reactivating or duplicating.");

    await frame.getByLabel("New start date").fill(dupWindow.start);
    await frame.getByLabel("New end date").fill(dupWindow.end);
    await expect(duplicateButton).toBeEnabled();

    const copied = page.waitForResponse(
      (r) => r.url() === `${PHARMACY_API}/api/v1/item-promotions/${original.id}/duplicate` && r.request().method() === "POST",
    );
    await click(duplicateButton);

    const response = await copied;
    expect(response.status()).toBe(201);
    duplicate = (await response.json()) as Offer;
    createdOffers.push(duplicate.id);
    expect(duplicate).toMatchObject({ name: offerName, price: editedPrice, sourcePromotionId: original.id, imageUrl: original.imageUrl });

    const copy = offerRows().filter({ hasText: `reactivated from #${original.id}` });
    await expect(copy).toHaveCount(1);
    await expect(copy.locator("td").nth(2)).toHaveText(windowText(dupWindow));
    await expect(offerRows()).toHaveCount(2);

    // The window is spent: it has to be set again for the next copy.
    await expect(frame.getByLabel("New start date")).toHaveValue("");
  });

  test("archives the offer: it leaves the storefront for the archive library", async () => {
    const originalRow = offerRows().filter({ hasNotText: "reactivated from" });

    const archived = page.waitForResponse(
      (r) => r.url() === `${PHARMACY_API}/api/v1/item-promotions/${original.id}/archive` && r.request().method() === "PATCH",
    );
    await click(originalRow.getByRole("button", { name: "Archive" }));
    expect((await archived).status()).toBe(200);

    await expect(originalRow).toHaveCount(0);

    // Kept, with its image, ready to run again.
    const libraryRow = archivedCard().locator("tbody tr").filter({ hasText: offerName });
    await expect(libraryRow).toHaveCount(1);
    await expect(libraryRow).toContainText(money(editedPrice, settings));
    await expect(libraryRow).toContainText(displayDate(isoDate(0, timeZone()), settings.locale));
    await expectImageLoaded(libraryRow.getByRole("img", { name: offerName }));

    // Gone from the storefront on its next load; its copy is still there.
    await expectOnStorefront(
      shopper,
      shopperFrame,
      offerName,
      (shown) => !shown.some((o) => o.id === original.id) && shown.some((o) => o.id === duplicate.id),
      "the storefront drops the archived offer and keeps its copy",
    );
  });

  test("reactivates it from the archive library, reusing its image", async () => {
    const libraryRow = archivedCard().locator("tbody tr").filter({ hasText: offerName });
    const reactivate = libraryRow.getByRole("button", { name: "Reactivate" });
    await expect(reactivate).toBeDisabled();

    await frame.getByLabel("New start date").fill(reactivatedWindow.start);
    await frame.getByLabel("New end date").fill(reactivatedWindow.end);

    const revived = page.waitForResponse(
      (r) => r.url() === `${PHARMACY_API}/api/v1/item-promotions/${original.id}/reactivate` && r.request().method() === "POST",
    );
    await click(reactivate);

    const response = await revived;
    expect(response.status()).toBe(201);
    reactivated = (await response.json()) as Offer;
    createdOffers.push(reactivated.id);
    expect(reactivated).toMatchObject({ name: offerName, sourcePromotionId: original.id, imageUrl: original.imageUrl });

    const row = offerRows().filter({ hasText: windowText(reactivatedWindow) });
    await expect(row).toHaveCount(1);
    await expect(row).toContainText(`reactivated from #${original.id}`);

    // The archived run stays in the library for comparison.
    await expect(libraryRow).toHaveCount(1);

    await expectOnStorefront(
      shopper,
      shopperFrame,
      offerName,
      (shown) => shown.some((o) => o.id === reactivated.id),
      "the storefront shows the reactivated offer",
    );
    await expectImageLoaded(offerCard(shopperFrame, reactivated.id).getByRole("img"));
  });

  // BUG (new): the admin screens read their lists through the storefront's
  // edge-cacheable endpoints. GET /item-promotions/all (the offers table) and
  // GET /item-promotions/categories/all (the categories card and the offer
  // form's select) answer "Cache-Control: public, max-age=15, s-maxage=45"
  // since 36d89bd, and AdminView re-reads them each time the screen opens and
  // after each category change. Within 15 s the browser answers from its copy —
  // up to a minute behind Cloudflare in production. Seen here: an offer archived
  // in the admin is back in "Offers", still "Ativa", when the shopkeeper returns
  // to the screen; a category just added is missing from the list (and the
  // select) until a later visit, and a rename or delete shows the old state.
  test("an offer archived in the admin stays out of its list when the admin is opened again", async () => {
    test.fail(true, "The admin's offer list is an edge-cacheable read: re-opened within 15 s it is the browser's stale copy");

    const category = (await categories(page)).find((c) => !c.name.includes(" e2e "))!;
    const name = unique("Stale");
    const { status, body: stale } = await createOffer(page, token(), {
      name,
      price: 1.5,
      priceBefore: 3,
      categoryId: category.id,
      dateStart: `${isoDate(-1, timeZone())}T00:00:00`,
      dateEnd: `${isoDate(9, timeZone())}T00:00:00`,
      image: png(),
    });
    expect(status).toBe(201);
    createdOffers.push(stale.id);

    // The list as the admin screen would read it right now, new offer included.
    expect((await refetch(page, "/api/v1/item-promotions/all")).cacheControl).toBe(PUBLIC_READ_CACHE);
    await reopenAdmin();
    const row = offersCard().locator("tbody tr").filter({ hasText: name });
    await expect(row).toHaveCount(1);

    const archived = page.waitForResponse(
      (r) => r.url() === `${PHARMACY_API}/api/v1/item-promotions/${stale.id}/archive` && r.request().method() === "PATCH",
    );
    await click(row.getByRole("button", { name: "Archive" }));
    expect((await archived).status()).toBe(200);
    await expect(row).toHaveCount(0);

    // Back to the shop and into the admin again: the archived offer must stay out.
    await reopenAdmin();
    await expect(offersCard().locator("tbody tr").first()).toBeVisible();
    await expect(row).toHaveCount(0, { timeout: 5_000 });
  });

  // ---------------------------------------------------------------- insights

  test("insights, in English: alerts, funnel, sales and per-offer performance", async () => {
    await openInsights();
    range = {
      from: await frame.getByLabel("From", { exact: true }).inputValue(),
      to: await frame.getByLabel("To", { exact: true }).inputValue(),
    };

    // Applying the range reloads every panel; the page must show exactly what
    // the API answered, in English and in the shop's formats.
    const reloaded = Promise.all(
      (["funnel", "promotions", "sales", "alerts"] as const).map((name) =>
        page.waitForResponse((r) => r.url().startsWith(`${PHARMACY_API}/api/v1/analytics/${name}`)),
      ),
    );
    await click(frame.getByRole("button", { name: "Apply" }));
    const [funnel, performance, sales, alerts] = (await Promise.all((await reloaded).map((r) => r.json()))) as [
      Funnel,
      PerformanceRow[],
      Sales,
      Alert[],
    ];
    funnelBefore = funnel;
    salesBefore = sales;

    // Alerts: the API's own sentences, written in the request's language.
    const alertItems = card(frame, "Operational alerts").locator("li");
    await expect(alertItems).toHaveText(alerts.map((a) => a.message));
    for (const alert of alerts) expect(alert.message).toMatch(ENGLISH_ALERT);
    for (const w of [dupWindow, reactivatedWindow]) {
      await expect(alertItems.filter({ hasText: `"${offerName}" ends on ${alertDate(w.end)}.` })).toHaveCount(1);
    }

    // Funnel: every step, with its conversion from the one before.
    await expect(card(frame, "Funnel").locator(".border.rounded")).toHaveText([
      line(String(funnel.promotionViews), "Saw an offer"),
      line(String(funnel.addToCart), "Added to cart", percent(funnel.viewToCartRate, settings)),
      line(String(funnel.checkoutStarted), "Started checkout", percent(funnel.cartToCheckoutRate, settings)),
      line(String(funnel.whatsAppClicks), "Went to WhatsApp", percent(funnel.checkoutToHandoffRate, settings)),
      line(String(funnel.orders), "Orders recorded"),
    ]);

    // Sales, in the shop's currency.
    await expect(card(frame, "Sales").locator(".border.rounded")).toHaveText([
      line(String(sales.orders), "Orders"),
      line(money(sales.revenue, settings), "Revenue"),
      line(money(sales.averageOrderValue, settings), "Average order"),
      line(`${sales.pickupOrders} / ${sales.deliveryOrders}`, "Pick-up / Delivery"),
    ]);

    // Per offer: every row the API reports, in its order.
    const table = card(frame, "Performance by offer");
    await expect(table.getByRole("columnheader")).toHaveText(["Offer", "Visits", "Added to cart", "Conversion", "Qty sold", "Revenue"]);

    const expectedRows = performance.map((r) => [
      `${r.name}${r.sourcePromotionId ? " reactivated" : ""}`,
      String(r.views),
      String(r.addToCart),
      percent(r.conversionRate, settings),
      String(r.orderedQuantity),
      money(r.revenue, settings),
    ]);
    await expect
      .poll(() =>
        table
          .locator("tbody tr")
          .evaluateAll((rows) =>
            rows.map((row) => [...row.querySelectorAll("td")].map((td) => (td.textContent ?? "").replace(/\s+/g, " ").trim())),
          ),
      )
      .toEqual(expectedRows);
  });

  // Used to send no promotion_view at all: ProductGrid observed its cards from an immediate watch, before they existed.
  test("an offer looked at on the storefront counts as viewed", async () => {
    // Looked at in full by the shopper in "the new offer is on the storefront";
    // events are batched for 5 seconds before they are sent.
    await expect
      .poll(
        async () => {
          const { body } = await api<PerformanceRow[]>(
            page,
            "pharmacy",
            `/api/v1/analytics/promotions?from=${range.from}&to=${range.to}&limit=50`,
            { token: token() },
          );
          return body.find((r) => r.promotionId === original.id)?.views ?? 0;
        },
        { message: "views of the new offer", timeout: 15_000 },
      )
      .toBeGreaterThan(0);
  });

  test("an order placed on the storefront reaches the insights", async () => {
    await searchStorefront(shopper, shopperFrame, offerName);
    await click(offerCard(shopperFrame, duplicate.id).getByRole("button", { name: "Add" }));

    await goTo(shopperFrame, "Cart");
    await expect(shopperFrame.getByLabel("Fulfilment")).toHaveValue("pickup");
    await click(card(shopperFrame, "Summary").getByRole("link", { name: "Continue" }));

    await shopperFrame.locator("#payment-method").selectOption({ label: "Bank transfer" });
    await shopperFrame.getByLabel("Full name").fill("Rangi Fictional-Buyer");
    await click(shopperFrame.getByRole("button", { name: "Place order" }));

    const recorded = shopper.waitForResponse(
      (r) => r.url() === `${PHARMACY_API}/api/v1/orders` && r.request().method() === "POST",
    );
    await click(shopperFrame.getByRole("dialog", { name: "Place order" }).getByRole("button", { name: "Confirm" }));
    const response = await recorded;
    expect(response.status(), "429 means the order limit (10 per 5 min) is spent: wait and rerun").toBe(200);
    orderNumber = ((await response.json()) as { orderNumber: string }).orderNumber;

    const message = shopperFrame.getByTestId("demo-handoff").locator("pre");
    await expect(message).toContainText(`#${orderNumber}`);
    await expect(message).toContainText("*Pick-up in store*");
    await expect(message).toContainText("Payment method: Bank transfer");
    await click(shopperFrame.getByTestId("demo-handoff").getByRole("button", { name: "Close" }).last());

    const { funnel, sales, performance } = await openInsights();

    expect(sales.orders).toBeGreaterThanOrEqual(salesBefore.orders + 1);
    expect(sales.pickupOrders).toBeGreaterThanOrEqual(salesBefore.pickupOrders + 1);
    expect(funnel.orders).toBeGreaterThanOrEqual(funnelBefore.orders + 1);
    expect(performance.find((r) => r.promotionId === duplicate.id)?.orderedQuantity ?? 0).toBeGreaterThanOrEqual(1);

    await expect(card(frame, "Sales").locator(".border.rounded").first()).toHaveText(line(String(sales.orders), "Orders"));
    await expect(card(frame, "Funnel").locator(".border.rounded").last()).toHaveText(line(String(funnel.orders), "Orders recorded"));

    // The shopper's steps reach the funnel too, once their 5-second batch is sent.
    await expect
      .poll(
        async () => {
          const { body } = await api<Funnel>(page, "pharmacy", `/api/v1/analytics/funnel?from=${range.from}&to=${range.to}`, {
            token: token(),
          });
          return {
            addToCart: body.addToCart > funnelBefore.addToCart,
            checkoutStarted: body.checkoutStarted > funnelBefore.checkoutStarted,
            whatsAppClicks: body.whatsAppClicks > funnelBefore.whatsAppClicks,
          };
        },
        { message: "add to cart, checkout and WhatsApp steps counted", timeout: 20_000 },
      )
      .toEqual({ addToCart: true, checkoutStarted: true, whatsAppClicks: true });
  });

  test("CSV exports download: the period's orders and the offers", async () => {
    const exportCard = card(frame, "Export");
    await expect(exportCard.getByRole("button")).toHaveText([
      "Offers",
      "Performance by offer",
      "Funnel by day",
      "Orders",
      "Order items",
      "Change history",
    ]);

    const ordersDownload = page.waitForEvent("download");
    await click(exportCard.getByRole("button", { name: "Orders", exact: true }));
    const orders = await ordersDownload;
    expect(orders.suggestedFilename()).toBe(`orders_${range.from}_${range.to}.csv`);

    const orderLines = readFileSync(await orders.path(), "utf8").replace(/^﻿/, "").split(/\r?\n/);
    expect(orderLines[0]).toBe(
      "order_number,created_at,fulfillment_type,payment_method,delivery_city,items_subtotal,delivery_fee,total,item_count",
    );
    const ours = orderLines.find((l) => l.startsWith(`${orderNumber},`));
    expect(ours, `order ${orderNumber} in the export`).toBeDefined();
    const [, , fulfilment, payment, city, subtotal, fee, total, count] = ours!.split(",");
    expect({ fulfilment, payment, city, count }).toEqual({ fulfilment: "pickup", payment: "pix", city: "", count: "1" });
    expect(Number(subtotal)).toBeCloseTo(editedPrice, 2);
    expect(Number(fee)).toBe(0);
    expect(Number(total)).toBeCloseTo(editedPrice, 2);

    const offersDownload = page.waitForEvent("download");
    await click(exportCard.getByRole("button", { name: "Offers", exact: true }));
    const offers = await offersDownload;
    expect(offers.suggestedFilename()).toBe(`promotions_${range.from}_${range.to}.csv`);

    const offerLines = readFileSync(await offers.path(), "utf8").split(/\r?\n/);
    for (const [offer, status] of [
      [original, "Archived"],
      [duplicate, "Active"],
      [reactivated, "Active"],
    ] as const) {
      const row = offerLines.find((l) => l.startsWith(`${offer.id},${offerName},`));
      expect(row, `offer #${offer.id} in the export`).toBeDefined();
      expect(row).toContain(`,${status},`);
    }
  });

  // ---------------------------------------------------------------- categories

  // BUG: the same cause as "an offer archived in the admin stays out of its
  // list" above — AdminView reloads its categories from the edge-cacheable
  // GET /item-promotions/categories/all right after the POST, and the browser
  // answers that from the copy it read moments before.
  test("a category added in the admin shows in its list at once", async () => {
    test.fail(true, "The admin re-reads its categories from an edge-cacheable read: a new one is missing for up to 15 s");

    await reopenAdmin();
    // The list as the admin screen would read it right now.
    expect((await refetch(page, "/api/v1/item-promotions/categories/all")).cacheControl).toBe(PUBLIC_READ_CACHE);

    const name = unique("Cat");
    const section = card(frame, "Categories");
    await section.getByLabel("New category").fill(name);

    const added = page.waitForResponse((r) => r.url() === `${PHARMACY_API}/api/v1/categories` && r.request().method() === "POST");
    await click(section.getByRole("button", { name: "Add" }));
    const response = await added;
    expect(response.status()).toBe(201);
    const created = (await response.json()) as Category;
    createdCategories.push(created.id);

    try {
      expect(await apiCategoryNames()).toContain(name);

      await expect.poll(categoryNames, { timeout: 5_000 }).toContain(name);
      await expect(frame.getByRole("combobox", { name: "Category" }).locator("option", { hasText: name })).toHaveCount(1);
    } finally {
      // Gone again at once, rather than a chip on every visitor's storefront until afterAll.
      const { status } = await api(page, "pharmacy", `/api/v1/categories/${created.id}`, { method: "DELETE", token: token() });
      expect(status, `delete category #${created.id}`).toBe(204);
    }
  });

  test("categories: create, rename and delete one's own; a taken name is refused in English", async () => {
    // Each change is looked for on a later visit to the admin (the BUG above).
    test.setTimeout(180_000);
    await openAdmin();

    const name = unique("Cat");
    const renamed = `${name} v2`;
    const section = card(frame, "Categories");
    const newCategory = section.getByLabel("New category");
    const offerCategory = () => frame.getByRole("combobox", { name: "Category" });

    await newCategory.fill("");
    await expect(section.getByRole("button", { name: "Add" })).toBeDisabled();
    await newCategory.fill(name);

    const added = page.waitForResponse((r) => r.url() === `${PHARMACY_API}/api/v1/categories` && r.request().method() === "POST");
    await click(section.getByRole("button", { name: "Add" }));
    const response = await added;
    expect(response.status()).toBe(201);
    const created = (await response.json()) as Category;
    createdCategories.push(created.id);
    await expect(newCategory).toHaveValue("");
    expect(await apiCategoryNames()).toContain(name);

    await expectCategoryList((names) => names.includes(name), `"${name}" in the list`);
    await expect(offerCategory().locator("option", { hasText: name })).toHaveCount(1);

    // The same name again: refused by the API, in the page's language.
    await newCategory.fill(name);
    const refused = page.waitForResponse((r) => r.url() === `${PHARMACY_API}/api/v1/categories` && r.request().method() === "POST");
    await click(section.getByRole("button", { name: "Add" }));
    expect((await refused).status()).toBe(400);
    await expect(section.locator(".alert-danger")).toHaveText(`There is already a category called "${name}".`);
    await newCategory.fill("");

    // Rename.
    let row = await categoryRow(name);
    await expect(row.getByRole("button", { name: "Rename" })).toBeDisabled();
    await row.getByRole("textbox").fill(renamed);
    const put = page.waitForResponse(
      (r) => r.url() === `${PHARMACY_API}/api/v1/categories/${created.id}` && r.request().method() === "PUT",
    );
    await click(row.getByRole("button", { name: "Rename" }));
    expect((await put).status()).toBe(200);
    expect(await apiCategoryNames()).toEqual(expect.arrayContaining([renamed]));

    await expectCategoryList((names) => names.includes(renamed) && !names.includes(name), `"${name}" renamed in the list`);
    await expect(offerCategory().locator("option", { hasText: renamed })).toHaveCount(1);

    // Delete, after a confirmation.
    let question = "";
    page.once("dialog", (dialog) => {
      question = dialog.message();
      void dialog.accept();
    });
    row = await categoryRow(renamed);
    const deleted = page.waitForResponse(
      (r) => r.url() === `${PHARMACY_API}/api/v1/categories/${created.id}` && r.request().method() === "DELETE",
    );
    await click(row.getByRole("button", { name: "Delete" }));
    expect((await deleted).status()).toBe(204);
    expect(question).toBe(`Delete the category "${renamed}"?`);
    expect(await apiCategoryNames()).not.toContain(renamed);

    await expectCategoryList((names) => !names.includes(renamed), `"${renamed}" gone from the list`);
    await expect(offerCategory().locator("option", { hasText: renamed })).toHaveCount(0);
  });

  // ---------------------------------------------------------------- settings

  test("the settings page loads with the shop's data and its hero picture (nothing saved)", async () => {
    const writes: string[] = [];
    const onRequest = (r: { method: () => string; url: () => string }) => {
      if (r.method() !== "GET" && /\/api\/v1\/(store-settings|item-promotions\/media-assets)/.test(r.url())) {
        writes.push(`${r.method()} ${r.url()}`);
      }
    };
    page.on("request", onRequest);

    try {
      await openAdmin();
      await click(frame.getByRole("link", { name: "Settings" }));
      await expect(frame.getByRole("heading", { name: "Shop settings" })).toBeVisible();

      const current = await storeSettings(page);
      await expect(frame.getByLabel("Shop name")).toHaveValue(current.storeName);
      await expect(frame.getByLabel("Tagline")).toHaveValue(current.tagline ?? "");
      await expect(frame.getByLabel("Logo URL")).toHaveValue(current.logoUrl ?? "");
      await expect(frame.getByLabel("City", { exact: true })).toHaveValue(current.city ?? "");
      await expect(frame.getByLabel("Country (2 letters)")).toHaveValue(current.countryCode);
      await expect(frame.getByLabel("Time zone")).toHaveValue(current.timeZone);
      await expect(frame.getByLabel("Currency")).toHaveValue(current.currency);
      await expect(frame.getByLabel("Delivery fee")).toHaveValue(String(current.deliveryFee));
      await expect(frame.getByLabel("Minimum for delivery")).toHaveValue(String(current.minDeliveryTotal));
      await expect(frame.getByLabel("Cities served (one per line)")).toHaveValue(current.deliveryCities.join("\n"));

      // The language among those the deployment enables, each named in itself.
      const language = frame.getByLabel("Language");
      await expect(language).toHaveValue(current.locale);
      await expect(language.locator("option")).toHaveCount(current.enabledLocales.length);
      await expect(language.locator("option", { hasText: "English (New Zealand)" })).toHaveCount(1);

      // The hero's picture: its address, an upload button, and a preview of what is set.
      const hero = frame.getByLabel("Hero image URL");
      await expect(hero).toHaveValue(current.heroImageUrl ?? "");
      await expect(hero).toHaveAccessibleDescription(
        /^Upload a picture, or type a path on this site, such as \/hero\.jpg, or a full https address\./,
      );
      await expect(frame.getByRole("button", { name: "Upload a picture" })).toBeEnabled();
      await expect(frame.locator("#hero-image-file")).toHaveAttribute("accept", "image/jpeg,image/png,image/webp");
      await expect(frame.getByRole("img", { name: "Preview of the hero image" })).toHaveCount(current.heroImageUrl ? 1 : 0);

      for (const [label, on] of [
        ["Offers delivery", current.deliveryEnabled],
        ["Offers pick-up", current.pickupEnabled],
        ["Ask for a tax ID at checkout", current.collectTaxId],
        ["Ask for a postcode at checkout", current.collectPostalCode],
      ] as const) {
        if (on) await expect(frame.getByLabel(label)).toBeChecked();
        else await expect(frame.getByLabel(label)).not.toBeChecked();
      }

      // The demo's WhatsApp number is fixed by the environment, and says so.
      const whatsApp = frame.getByLabel("WhatsApp (digits only, with country code)");
      await expect(whatsApp).toHaveValue(current.whatsAppNumber ?? "");
      if (current.whatsAppNumberIsManagedByEnvironment) {
        await expect(whatsApp).toHaveJSProperty("readOnly", true);
        await expect(frame.getByText(/^Set by Store__WhatsAppNumber in the environment/)).toBeVisible();
      }

      for (const [index, weekday] of WEEKDAYS.entries()) {
        const first = current.openingHours[String(index + 1)]?.[0];
        if (!first) continue;
        await expect(frame.getByLabel(`Opens (${weekday})`).first()).toHaveValue(first.open);
        await expect(frame.getByLabel(`Closes (${weekday})`).first()).toHaveValue(first.close);
      }

      await click(frame.getByRole("link", { name: "Back", exact: true }));
      await expect(frame.getByRole("heading", { name: "Promotions admin" })).toBeVisible();
      expect(writes).toEqual([]);
    } finally {
      page.off("request", onRequest);
    }
  });

  // ---------------------------------------------------------------- next load

  test("a change made in the admin shows on the storefront's next load", async () => {
    test.setTimeout(120_000);
    const name = unique("Live");

    // The shopper looks for it before it exists, and the answer is one the
    // browser (and Cloudflare) may reuse.
    const answered = shopper.waitForResponse((r) => isSearchFor(r.url(), name));
    await searchStorefront(shopper, shopperFrame, name);
    expect((await answered).headers()["cache-control"]).toBe(PUBLIC_READ_CACHE);
    await expect(shopperFrame.getByText("No offers match those filters.")).toBeVisible();

    const category = (await categories(page)).find((c) => !c.name.includes(" e2e "))!;
    const { status, body: live } = await createOffer(page, token(), {
      name,
      price: 1.11,
      priceBefore: 2.22,
      categoryId: category.id,
      dateStart: `${isoDate(-1, timeZone())}T00:00:00`,
      dateEnd: `${isoDate(10, timeZone())}T00:00:00`,
      image: png(),
    });
    expect(status).toBe(201);
    createdOffers.push(live.id);

    // Nothing tells the open page (there is no SignalR any more); a new load of
    // the storefront shows it, once the cached answer has run out.
    const onNextLoad = async () => {
      await reloadDemo(shopper);
      return (await storefrontResults(shopper, shopperFrame, name))?.map((o) => o.id) ?? null;
    };
    await expect.poll(onNextLoad, { message: "the new offer on a later load", timeout: 45_000, intervals: [1_000, 2_000] }).toEqual([live.id]);
    await expect(offerCard(shopperFrame, live.id).locator(".fw-bold")).toHaveText(money(1.11, settings));

    await archiveOffer(page, token(), live.id);
    await expect.poll(onNextLoad, { message: "the archived offer gone on a later load", timeout: 45_000, intervals: [1_000, 2_000] }).toEqual([]);
  });

  // ---------------------------------------------------------------- session

  // BUG: after a reload the session is only restored when an admin route is
  // opened (router guard). Nothing restores it at start-up, so the navbar says
  // "Log in" although the refresh cookie is valid, and "Log in" leads to the
  // sign-in form — another sign-in, against a rate-limited endpoint.
  test("after a reload of the hub, the demo's navbar still offers Admin", async () => {
    test.fail(true, "The session is not restored on start-up; the navbar shows Log in");

    await reloadHub(page);
    await expect(nav(frame).getByRole("link", { name: "Home" })).toBeVisible();
    await expect(nav(frame).getByRole("link", { name: "Admin", exact: true })).toBeVisible({ timeout: 5_000 });
  });

  test("after a reload of the hub, /admin opens without signing in again", async () => {
    const signIns: string[] = [];
    const onRequest = (r: { url: () => string }) => {
      if (r.url().endsWith("/api/v1/auth/login")) signIns.push(r.url());
    };
    page.on("request", onRequest);

    try {
      await reloadHub(page);
      await expect(nav(frame).getByRole("link", { name: "Home" })).toBeVisible();

      const restored = page.waitForResponse((r) => r.url() === `${PHARMACY_API}/api/v1/auth/refresh`);
      const demo = demoFrame(page, "pharmacy");
      await demo.goto(new URL("/admin", demo.url()).toString());

      // The refresh cookie, set by pharmacy-api. for pharmacy. inside the hub,
      // brings the session back.
      expect((await restored).status()).toBe(200);
      await expect(frame.getByRole("heading", { name: "Promotions admin" })).toBeVisible();
      expect(new URL(demoFrame(page, "pharmacy").url()).pathname).toBe("/admin");
      await expect(offersCard().locator("tbody tr").first()).toBeVisible();
      await expect(nav(frame).getByRole("link", { name: "Admin", exact: true })).toBeVisible();
      expect(signIns).toEqual([]);
    } finally {
      page.off("request", onRequest);
    }
  });
});
