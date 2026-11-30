import { readFileSync } from "node:fs";
import { expect, test, type FrameLocator, type Locator, type Page } from "@playwright/test";
import { api, demoFrame, openDemo, unique } from "./support/hub";
import {
  PHARMACY_API,
  WEEKDAYS,
  activeOffers,
  archiveOffer,
  categories,
  click,
  createOffer,
  displayDate,
  expectGridToMatch,
  expectImageLoaded,
  gridOffers,
  isoDate,
  lookAt,
  momentOn,
  money,
  newHubPage,
  offerById,
  offerCard,
  offerCards,
  percent,
  pinHolidays,
  png,
  reloadHub,
  storeSettings,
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
// Tests marked test.fail() describe what the demo should do and currently does
// not; each one names the bug. Remove the mark once the bug is fixed.

// Bootstrap turns on smooth scrolling unless the visitor prefers reduced motion;
// instant scrolls keep clicks inside the frame on target. (The demo's card hover
// animation ignores the preference; click() in support/pharmacy.ts handles it.)
test.use({ contextOptions: { reducedMotion: "reduce" } });

const nav = (frame: FrameLocator) => frame.getByRole("navigation");

async function goTo(frame: FrameLocator, link: "Home" | "Cart" | "Contact" | "Admin" | "Log in") {
  await click(nav(frame).getByRole("link", { name: link, exact: true }));
}

/** A Bootstrap card of the demo, by its heading. */
const card = (frame: FrameLocator, title: string): Locator =>
  frame.locator(".card").filter({ has: frame.getByRole("heading", { name: title, exact: true }) });

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** A summary line such as "Products $30.98", whatever the spacing. */
const line = (...parts: string[]) => new RegExp(`^\\s*${parts.map(escape).join("\\s*")}\\s*$`);

const timeZone = () => test.info().project.use.timezoneId ?? "Pacific/Auckland";

async function searchStorefront(page: Page, frame: FrameLocator, term: string) {
  await goTo(frame, "Home");
  await frame.getByRole("searchbox", { name: "Search" }).fill(term);
  await expectGridToMatch(page, frame, { search: term });
}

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
    await expect(frame.getByRole("heading", { level: 1, name: settings.storeName })).toBeVisible();
    if (settings.tagline) await expect(frame.getByText(settings.tagline, { exact: true })).toBeVisible();
    await expect.poll(() => context().title()).toContain(settings.storeName);

    await expectGridToMatch(page, frame, {});
    const offers = (await activeOffers(page)).items;
    expect(offers.length).toBeGreaterThan(0);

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
      await expect(shown.locator(".fw-bold")).toHaveText(money(offer.price, settings));
      await expect(shown.locator(".text-decoration-line-through")).toHaveText(money(offer.priceBefore, settings));

      const image = shown.getByRole("img", { name: `Photo of ${offer.name}`, exact: true });
      await expect(image).toHaveAttribute("src", `${PHARMACY_API}${offer.imageUrl}`);
      await expectImageLoaded(image);
    }
  });

  test("search narrows the grid to offers whose name matches", async ({ page }) => {
    const { frame } = await openDemo(page, "pharmacy");
    await expectGridToMatch(page, frame, {});

    // A word from a live offer, written as it is in the name.
    const all = (await activeOffers(page, {}, 50)).items;
    const target = all[0];
    const term = target.name.split(" ")[0];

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

    await click(frame.getByRole("button", { name: "Clear" }));
    await expect(search).toHaveValue("");
    await expectGridToMatch(page, frame, {});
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

  test("the category filter shows only that category's offers", async ({ page }) => {
    const { frame } = await openDemo(page, "pharmacy");

    const all = (await activeOffers(page, {}, 50)).items;
    const shopCategories = await categories(page);

    const select = frame.getByRole("combobox", { name: "Category" });
    await expect(select.locator("option")).toHaveText(["All", ...shopCategories.map((c) => c.name)]);

    // One holding some, but not all, of the live offers.
    const category = shopCategories.find((c) => {
      const count = all.filter((o) => o.categoryId === c.id).length;
      return count > 0 && count < all.length;
    });
    expect(category, "a category with some of the live offers").toBeDefined();

    await select.selectOption({ label: category!.name });
    await expectGridToMatch(page, frame, { categoryId: category!.id });

    const inCategory = new Set(all.filter((o) => o.categoryId === category!.id).map((o) => o.id));
    const shown = await gridOffers(frame);
    expect(shown.length).toBe(Math.min(12, inCategory.size));
    for (const offer of shown) expect(inCategory.has(offer.id), `${offer.name} is in ${category!.name}`).toBe(true);
  });

  // BUG: the price range never filters. PromotionFilters.vue binds the boxes
  // with v-model on <input type="number">, which Vue casts to a number, and
  // toNumber() then calls value.trim(): "TypeError: x.trim is not a function" on
  // Apply. While a price is in a box, the category and sort selects fail the same
  // way, until Clear empties it.
  test("the price range keeps the grid within it", async ({ page }) => {
    test.fail(true, "Price range filter throws TypeError (trim on a number)");

    const { frame } = await openDemo(page, "pharmacy");

    const all = (await activeOffers(page, { sort: "priceAsc" }, 50)).items;
    const prices = [...new Set(all.map((o) => o.price))].sort((a, b) => a - b);
    test.skip(prices.length < 3, "needs three different live prices");

    // Leaves out the cheapest and the dearest offers.
    const min = prices[1];
    const max = prices[prices.length - 2];

    await frame.getByLabel("Min price").fill(String(min));
    await frame.getByLabel("Max price").fill(String(max));
    await click(frame.getByRole("button", { name: "Apply" }));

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
  });

  test("sorts by lowest and highest price, name, newest and ending soon", async ({ page }) => {
    const { frame } = await openDemo(page, "pharmacy");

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

  test("privacy page states what stays in the browser", async ({ page }) => {
    const { frame } = await openDemo(page, "pharmacy");

    await click(frame.getByRole("contentinfo").getByRole("link", { name: "Privacy" }));

    await expect(frame.getByRole("heading", { level: 2, name: "Privacy" })).toBeVisible();
    for (const heading of [
      "What never leaves your browser",
      "What the shop records",
      "Usage measurement",
      "Cart",
      "Questions",
    ]) {
      await expect(frame.getByRole("heading", { level: 5, name: heading, exact: true })).toBeVisible();
    }
    await expect(frame.getByText("None of it is sent to or stored by the shop", { exact: false })).toBeVisible();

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

  test("cart: add offers, change quantities, NZD totals, pick-up or delivery by the shop's rules", async () => {
    const cheapest = (await activeOffers(page, { sort: "priceAsc" }, 50)).items;
    expect(cheapest.length).toBeGreaterThanOrEqual(3);
    const [a, b, c] = cheapest;

    await frame.getByRole("combobox", { name: "Sort" }).selectOption({ label: "Lowest price" });
    await expectGridToMatch(page, frame, { sort: "priceAsc" });

    for (const offer of [a, b, c]) await click(offerCard(frame, offer.id).getByRole("button", { name: "Add" }));
    await expect(frame.locator(".cart-float .badge")).toHaveText("3");

    await goTo(frame, "Cart");
    await expect(frame.getByRole("heading", { name: "My cart" })).toBeVisible();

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

    await click(rowA.getByRole("button", { name: "Decrease quantity" }));
    await click(rowA.getByRole("button", { name: "Decrease quantity" }));
    await click(rowA.getByRole("button", { name: "Decrease quantity" }));
    await expect(rowA.locator("span.mx-2")).toHaveText("1");

    // Removing a line takes it out of the totals.
    await click(cartRow(c.name).getByRole("button", { name: "Remove" }));
    await expect(cartRow(c.name)).toHaveCount(0);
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

    await click(card(frame, "Summary").getByRole("link", { name: "Continue" }));
    await expect(frame.getByRole("heading", { name: "Checkout" })).toBeVisible();

    const summary = card(frame, "Order summary");
    await expect(summary.locator("li")).toHaveText(lines.map((l) => `${l.offer.name} x${l.quantity}`));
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
    expect(response.status()).toBe(200);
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

  // BUG: CheckoutView.vue collects "Additional details" (the address
  // complement: flat number, gate code, delivery note) but never puts it in
  // the WhatsApp message, so it never reaches the shop.
  test("the WhatsApp message carries the additional delivery details", async () => {
    test.fail(true, "Checkout drops 'Additional details' from the WhatsApp message");

    await expect(frame.getByTestId("demo-handoff").locator("pre")).toContainText("Ring the bell twice", { timeout: 2_000 });
  });

  test("closing the message returns to the shop, still inside the hub", async () => {
    const handoff = frame.getByTestId("demo-handoff");
    await click(handoff.getByRole("button", { name: "Close" }).last());

    await expect(handoff).toHaveCount(0);
    await expect.poll(() => new URL(demoFrame(page, "pharmacy").url()).pathname).toBe("/");
    await expect(frame.locator(".cart-float .badge")).toHaveCount(0);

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
// ADMIN — one signed-in page for the whole block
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
  promotionName?: string | null;
  date?: string | null;
  count?: number | null;
}

/** The alert sentences of the English build, any name, date or count. */
const ENGLISH_ALERT =
  /^(".+" ends on \d{2}\/\d{2}\/\d{4}\.|".+" is past its end date and is still marked as active\.|".+" has an offer price at or above the original price\.|\d+ offer\(s\) have no image file on disk\.)$/;

test.describe.serial("admin, through the demo account", () => {
  let page: Page;
  let frame: FrameLocator;
  let settings: StoreSettings;
  let session: { token: string | null };

  // Everything created here, archived or deleted in afterAll.
  const createdOffers: number[] = [];
  let createdCategory: Category | null = null;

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

  test.beforeAll(async ({ browser }, testInfo) => {
    page = await newHubPage(browser, testInfo);
    session = trackSession(page);
    ({ frame } = await openDemo(page, "pharmacy"));
    settings = await storeSettings(page);

    const tz = timeZone();
    firstWindow = { start: isoDate(-2, tz), end: isoDate(5, tz) };
    dupWindow = { start: isoDate(-1, tz), end: isoDate(6, tz) };
    reactivatedWindow = { start: isoDate(-1, tz), end: isoDate(4, tz) };
  });

  test.afterAll(async () => {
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

        if (createdCategory) {
          const { body } = await api<Category[]>(page, "pharmacy", "/api/v1/categories", { token: bearer });
          if (body.some((c) => c.id === createdCategory!.id)) {
            const { status } = await api(page, "pharmacy", `/api/v1/categories/${createdCategory.id}`, {
              method: "DELETE",
              token: bearer,
            });
            if (status !== 204) problems.push(`delete category #${createdCategory.id}: ${status}`);
          }
        }

        // Revokes the refresh token: the session ends with the run.
        await api(page, "pharmacy", "/api/v1/auth/logout", { method: "POST" });
      } else if (createdOffers.length > 0 || createdCategory) {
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

    await expect(frame.locator(".alert-danger")).toBeVisible();
    await expect(frame.getByLabel("Password")).toHaveValue("");
    expect(new URL(demoFrame(page, "pharmacy").url()).pathname).toBe("/login");
    await expect(nav(frame).getByRole("link", { name: "Log in" })).toBeVisible();
  });

  // BUG: stores/auth.ts returns hard-coded Portuguese for failed sign-ins
  // ("Usuário ou senha incorretos.", "Muitas tentativas...") instead of the
  // locale's auth.failed, which en-NZ.ts already defines.
  test("the refusal is explained in English", async () => {
    test.fail(true, "Sign-in errors are hard-coded in Portuguese in stores/auth.ts");

    await expect(frame.locator(".alert-danger")).toHaveText("Incorrect username or password.", { timeout: 2_000 });
  });

  test("the demo account button signs in to the admin", async () => {
    const signIn = page.waitForResponse((r) => r.url() === `${PHARMACY_API}/api/v1/auth/login`);
    await click(frame.getByRole("button", { name: "Sign in with the demo account" }));

    const response = await signIn;
    expect(response.status(), "429 means the sign-in limit (10 per 5 min) is spent: wait and rerun").toBe(200);
    session.token = ((await response.json()) as { accessToken: string }).accessToken;

    await expect(frame.getByRole("heading", { name: "Promotions admin" })).toBeVisible();
    expect(new URL(demoFrame(page, "pharmacy").url()).pathname).toBe("/admin");
    await expect(nav(frame).getByRole("link", { name: "Admin", exact: true })).toBeVisible();
    await expect(nav(frame).getByRole("link", { name: "Log in" })).toHaveCount(0);
    await expect(frame.getByRole("button", { name: "Sign out" })).toBeVisible();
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
    await searchStorefront(page, frame, offerName);

    const shown = offerCard(frame, original.id);
    await expect(shown.getByRole("heading", { name: offerName, exact: true })).toBeVisible();
    await expect(shown.locator(".fw-bold")).toHaveText(money(firstPrice, settings));
    await expect(shown.locator(".text-decoration-line-through")).toHaveText(money(priceBefore, settings));
    await expect(shown).toContainText(
      `Offer valid from ${displayDate(firstWindow.start, settings.locale)} to ${displayDate(firstWindow.end, settings.locale)}`,
    );

    const image = shown.getByRole("img", { name: `Photo of ${offerName}`, exact: true });
    await expect(image).toHaveAttribute("src", `${PHARMACY_API}${original.imageUrl}`);
    await expectImageLoaded(image);
    expect(await image.evaluate((img: HTMLImageElement) => img.naturalWidth), "the 48 px PNG uploaded").toBe(48);

    // Looked at in full, which should count as a view (see "counts as viewed").
    await lookAt(shown);
  });

  test("edits the offer's price", async () => {
    await openAdmin();
    await click(offerRows().getByRole("button", { name: "Edit" }));

    await expect(frame.getByRole("heading", { name: `Edit offer #${original.id}` })).toBeVisible();
    await expect(frame.getByLabel("Name", { exact: true })).toHaveValue(offerName);
    await expect(frame.getByLabel("Price", { exact: true })).toHaveValue(String(firstPrice));
    // Editing keeps the image; it is replaced through reactivation only.
    await expect(frame.getByLabel("Image", { exact: true })).toHaveCount(0);

    await frame.getByLabel("Price", { exact: true }).fill(String(editedPrice));

    const saved = page.waitForResponse(
      (r) => r.url() === `${PHARMACY_API}/api/v1/item-promotions/${original.id}` && r.request().method() === "PUT",
    );
    await click(frame.getByRole("button", { name: "Save offer" }));
    expect((await saved).status()).toBe(200);

    await expect(frame.getByRole("heading", { name: "New offer" })).toBeVisible();
    await expect(offerRows().locator("td").nth(1)).toHaveText(money(editedPrice, settings));

    await searchStorefront(page, frame, offerName);
    await expect(offerCard(frame, original.id).locator(".fw-bold")).toHaveText(money(editedPrice, settings));
  });

  // BUG: AdminView.vue's dateInputValue() fills the edit form with
  // new Date(value).toISOString().slice(0, 10) — the UTC date. East of UTC (the
  // shop's own Pacific/Auckland) that is the day before, so saving any edit
  // moves the offer's window one day earlier: created 28/11–05/12, it reads
  // 27/11–04/12 after changing only the price, and shifts again on every edit.
  test("editing the price keeps the offer's dates", async () => {
    test.fail(true, "Editing an offer shifts its window one day earlier east of UTC");

    const after = await offerById(page, original.id);
    expect(after.dateStart.slice(0, 10)).toBe(firstWindow.start);
    expect(after.dateEnd.slice(0, 10)).toBe(firstWindow.end);
  });

  test("duplicates the offer under a new window", async () => {
    await openAdmin();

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

    // Gone from the storefront; its copy is still there.
    await searchStorefront(page, frame, offerName);
    await expect(offerCard(frame, original.id)).toHaveCount(0);
    await expect(offerCard(frame, duplicate.id)).toBeVisible();
  });

  test("reactivates it from the archive library, reusing its image", async () => {
    await openAdmin();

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

    await searchStorefront(page, frame, offerName);
    await expectImageLoaded(offerCard(frame, reactivated.id).getByRole("img"));
  });

  // ---------------------------------------------------------------- insights

  test("insights, in English: alerts, funnel, sales and per-offer performance", async () => {
    await openInsights();
    const dates = frame.getByRole("main").locator('input[type="date"]');
    range = { from: await dates.first().inputValue(), to: await dates.last().inputValue() };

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

    // Alerts: written in English from their kind, never the API's Portuguese.
    const alertItems = card(frame, "Operational alerts").locator("li");
    await expect(alertItems).toHaveCount(alerts.length);
    for (const text of await alertItems.allTextContents()) expect(text.trim()).toMatch(ENGLISH_ALERT);
    for (const alert of alerts) await expect(alertItems.filter({ hasText: alert.message })).toHaveCount(0);
    for (const w of [dupWindow, reactivatedWindow]) {
      await expect(alertItems.filter({ hasText: `"${offerName}" ends on ${displayDate(w.end, settings.locale)}.` })).toHaveCount(1);
    }

    // Funnel: every step, with its conversion from the one before.
    await expect(card(frame, "Funnel").locator(".border.rounded")).toHaveText([
      line(String(funnel.promotionViews), "Viewed an offer"),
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
      line(`${sales.pickupOrders} / ${sales.deliveryOrders}`, "Pickup / Delivery"),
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

  // BUG: the storefront never reports an offer view. ProductGrid.vue starts its
  // impressions observer from watch(() => props.products.length, observeCards,
  // { flush: "post", immediate: true }); "immediate" runs it during setup, before
  // the cards' template refs exist, and since HomeView mounts the grid only once
  // it has products, the length never changes afterwards (until an infinite-scroll
  // page 2). No promotion_view is ever sent for what a visitor sees, so "Viewed
  // an offer" and every offer's "Visits" only ever show the seeded history.
  // add_to_cart and the later steps do arrive (see the order test below).
  test("an offer looked at on the storefront counts as viewed", async () => {
    test.fail(true, "ProductGrid never observes its cards, so promotion_view is never sent");

    // Looked at in full in "the new offer is on the storefront"; events are
    // batched for 5 seconds before they are sent.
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
        { message: "views of the new offer", timeout: 8_000 },
      )
      .toBeGreaterThan(0);
  });

  test("an order placed on the storefront reaches the insights", async () => {
    await searchStorefront(page, frame, offerName);
    await click(offerCard(frame, duplicate.id).getByRole("button", { name: "Add" }));

    await goTo(frame, "Cart");
    await expect(frame.getByLabel("Fulfilment")).toHaveValue("pickup");
    await click(card(frame, "Summary").getByRole("link", { name: "Continue" }));

    await frame.locator("#payment-method").selectOption({ label: "Bank transfer" });
    await frame.getByLabel("Full name").fill("Rangi Fictional-Buyer");
    await click(frame.getByRole("button", { name: "Place order" }));

    const recorded = page.waitForResponse(
      (r) => r.url() === `${PHARMACY_API}/api/v1/orders` && r.request().method() === "POST",
    );
    await click(frame.getByRole("dialog", { name: "Place order" }).getByRole("button", { name: "Confirm" }));
    const response = await recorded;
    expect(response.status()).toBe(200);
    orderNumber = ((await response.json()) as { orderNumber: string }).orderNumber;

    const message = frame.getByTestId("demo-handoff").locator("pre");
    await expect(message).toContainText(`#${orderNumber}`);
    await expect(message).toContainText("*Pick-up in store*");
    await expect(message).toContainText("Payment method: Bank transfer");
    await click(frame.getByTestId("demo-handoff").getByRole("button", { name: "Close" }).last());

    const { funnel, sales, performance } = await openInsights();

    expect(sales.orders).toBeGreaterThanOrEqual(salesBefore.orders + 1);
    expect(sales.pickupOrders).toBeGreaterThanOrEqual(salesBefore.pickupOrders + 1);
    expect(funnel.orders).toBeGreaterThanOrEqual(funnelBefore.orders + 1);
    expect(performance.find((r) => r.promotionId === duplicate.id)?.orderedQuantity ?? 0).toBeGreaterThanOrEqual(1);

    await expect(card(frame, "Sales").locator(".border.rounded").first()).toHaveText(line(String(sales.orders), "Orders"));
    await expect(card(frame, "Funnel").locator(".border.rounded").last()).toHaveText(line(String(funnel.orders), "Orders recorded"));

    // This visit's steps reach the funnel too, once their 5-second batch is sent.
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
        { message: "add to cart, checkout and WhatsApp steps counted" },
      )
      .toEqual({ addToCart: true, checkoutStarted: true, whatsAppClicks: true });
  });

  test("CSV exports download: the period's orders and the offers", async () => {
    const exportCard = card(frame, "Export");

    const ordersDownload = page.waitForEvent("download");
    await click(exportCard.getByRole("button", { name: "orders", exact: true }));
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
    await click(exportCard.getByRole("button", { name: "promotions", exact: true }));
    const offers = await offersDownload;
    expect(offers.suggestedFilename()).toMatch(/^promotions_.+\.csv$/);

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

  test("categories: create, rename and delete one's own", async () => {
    await openAdmin();

    const name = unique("Cat");
    const renamed = `${name} v2`;
    const section = card(frame, "Categories");
    const offerCategory = frame.getByRole("combobox", { name: "Category" });

    await expect(section.getByRole("button", { name: "Add" })).toBeDisabled();
    await section.getByLabel("New category").fill(name);

    const added = page.waitForResponse((r) => r.url() === `${PHARMACY_API}/api/v1/categories` && r.request().method() === "POST");
    await click(section.getByRole("button", { name: "Add" }));
    const response = await added;
    expect(response.status()).toBe(201);
    createdCategory = (await response.json()) as Category;

    await categoryRow(name);
    await expect(section.getByLabel("New category")).toHaveValue("");
    await expect(offerCategory.locator("option", { hasText: name })).toHaveCount(1);

    // Rename.
    let row = await categoryRow(name);
    await expect(row.getByRole("button", { name: "Rename" })).toBeDisabled();
    await row.getByRole("textbox").fill(renamed);
    await click(row.getByRole("button", { name: "Rename" }));

    await categoryRow(renamed);
    await expect.poll(categoryNames).not.toContain(name);
    await expect(offerCategory.locator("option", { hasText: renamed })).toHaveCount(1);

    // Delete, after a confirmation.
    let question = "";
    page.once("dialog", (dialog) => {
      question = dialog.message();
      void dialog.accept();
    });
    row = await categoryRow(renamed);
    const deleted = page.waitForResponse(
      (r) => r.url() === `${PHARMACY_API}/api/v1/categories/${createdCategory!.id}` && r.request().method() === "DELETE",
    );
    await click(row.getByRole("button", { name: "Delete" }));
    expect((await deleted).status()).toBe(204);
    expect(question).toBe(`Delete the category "${renamed}"?`);

    await expect.poll(categoryNames).not.toContain(renamed);
    await expect(offerCategory.locator("option", { hasText: renamed })).toHaveCount(0);
    createdCategory = null;
  });

  // ---------------------------------------------------------------- settings

  test("the settings page loads with the shop's data (nothing saved)", async () => {
    const writes: string[] = [];
    const onRequest = (r: { method: () => string; url: () => string }) => {
      if (r.method() !== "GET" && r.url().includes("/api/v1/store-settings")) writes.push(`${r.method()} ${r.url()}`);
    };
    page.on("request", onRequest);

    try {
      await openAdmin();
      await click(frame.getByRole("link", { name: "Settings" }));
      await expect(frame.getByRole("heading", { name: "Shop settings" })).toBeVisible();

      const current = await storeSettings(page);
      await expect(frame.getByLabel("Shop name")).toHaveValue(current.storeName);
      await expect(frame.getByLabel("Tagline")).toHaveValue(current.tagline ?? "");
      await expect(frame.getByLabel("City", { exact: true })).toHaveValue(current.city ?? "");
      await expect(frame.getByLabel("Country (2 letters)")).toHaveValue(current.countryCode);
      await expect(frame.getByLabel("Time zone")).toHaveValue(current.timeZone);
      await expect(frame.getByLabel("Currency")).toHaveValue(current.currency);
      await expect(frame.getByLabel("Language")).toHaveValue(current.locale);
      await expect(frame.getByLabel("Delivery fee")).toHaveValue(String(current.deliveryFee));
      await expect(frame.getByLabel("Minimum for delivery")).toHaveValue(String(current.minDeliveryTotal));
      await expect(frame.getByLabel("Cities served (one per line)")).toHaveValue(current.deliveryCities.join("\n"));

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
        if (first) await expect(frame.getByLabel(`${weekday} Open now`).first()).toHaveValue(first.open);
      }

      await click(frame.getByRole("link", { name: "Back", exact: true }));
      await expect(frame.getByRole("heading", { name: "Promotions admin" })).toBeVisible();
      expect(writes).toEqual([]);
    } finally {
      page.off("request", onRequest);
    }
  });

  // ---------------------------------------------------------------- real time

  test("real time: an offer created or archived through the API comes and goes on the open storefront", async () => {
    const demo = () => demoFrame(page, "pharmacy");

    await goTo(frame, "Home");
    await frame.getByRole("combobox", { name: "Sort" }).selectOption({ label: "Newest" });
    await expectGridToMatch(page, frame, { sort: "newest" });

    // Set on this document: still there afterwards means no reload happened.
    await demo().evaluate(() => ((window as unknown as { __e2eSameDocument: boolean }).__e2eSameDocument = true));

    const name = unique("Live");
    const category = (await categories(page)).find((c) => !c.name.includes(" e2e "))!;
    const { status, body: live } = await createOffer(page, token(), {
      name,
      price: 1.11,
      priceBefore: 2.22,
      categoryId: category.id,
      dateStart: isoDate(-1, timeZone()),
      dateEnd: isoDate(10, timeZone()),
      image: png(),
    });
    expect(status).toBe(201);
    createdOffers.push(live.id);

    // Pushed through SignalR (PromotionsChanged); the grid refetches by itself.
    await expect(offerCards(frame).first()).toHaveAttribute("data-promotion-id", String(live.id));
    await expect(offerCard(frame, live.id).getByRole("heading", { name, exact: true })).toBeVisible();
    await expect(offerCard(frame, live.id).locator(".fw-bold")).toHaveText(money(1.11, settings));

    await archiveOffer(page, token(), live.id);
    await expect(offerCard(frame, live.id)).toHaveCount(0);

    expect(await demo().evaluate(() => (window as unknown as { __e2eSameDocument?: boolean }).__e2eSameDocument)).toBe(true);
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
