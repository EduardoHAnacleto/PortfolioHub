import { deflateSync, crc32 } from "node:zlib";
import { expect, type Browser, type FrameLocator, type Locator, type Page, type TestInfo } from "@playwright/test";
import { api, demoFrame, demoHosts } from "./hub";

/**
 * Helpers for the Pharmacy Storefront demo (a Vue SPA with an ASP.NET Core API),
 * driven inside the hub's demo window. Everything here talks to the demo as the
 * embedded site does: the API through `api()`, from the demo's own origin.
 */

export const PHARMACY_API = demoHosts.pharmacy.api;

// ===============================
// API shapes (the subset the tests read)
// ===============================

export interface OpeningRange {
  open: string;
  close: string;
}

export interface StoreSettings {
  storeName: string;
  tagline: string | null;
  address: string | null;
  city: string | null;
  countryCode: string;
  timeZone: string;
  email: string | null;
  whatsAppNumber: string | null;
  whatsAppNumberIsManagedByEnvironment: boolean;
  currency: string;
  locale: string;
  deliveryEnabled: boolean;
  pickupEnabled: boolean;
  deliveryFee: number;
  minDeliveryTotal: number;
  deliveryCities: string[];
  collectTaxId: boolean;
  collectPostalCode: boolean;
  openingHours: Record<string, OpeningRange[]>;
  footerText: string | null;
}

export interface Offer {
  id: number;
  name: string;
  price: number;
  priceBefore: number;
  imageUrl: string;
  dateStart: string;
  dateEnd: string;
  status: string;
  categoryId: number;
  sourcePromotionId: number | null;
  createdAt: string;
}

export interface Category {
  id: number;
  name: string;
}

export interface Paged<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalItems: number;
  hasMore: boolean;
}

export interface OfferFilter {
  search?: string;
  categoryId?: number;
  minPrice?: number;
  maxPrice?: number;
  sort?: "endingSoon" | "priceAsc" | "priceDesc" | "newest" | "name";
}

// ===============================
// Pages
// ===============================

/**
 * A page for a `test.describe.serial` block that keeps one session across its
 * tests (the sign-in limit allows only a few per run).
 *
 * `browser.newContext()` does not pick up the config's `use` options, so they
 * are copied here, with reduced motion as in the spec's `test.use`.
 */
export async function newHubPage(browser: Browser, testInfo: TestInfo): Promise<Page> {
  const use = testInfo.project.use;

  const context = await browser.newContext({
    baseURL: use.baseURL,
    locale: use.locale,
    timezoneId: use.timezoneId,
    viewport: use.viewport,
    userAgent: use.userAgent,
    deviceScaleFactor: use.deviceScaleFactor,
    isMobile: use.isMobile,
    hasTouch: use.hasTouch,
    reducedMotion: "reduce",
    acceptDownloads: true,
  });

  return context.newPage();
}

/**
 * Clicks something inside the demo window.
 *
 * Every Bootstrap card in the demo lifts 4 px on hover, with a transition that
 * ignores prefers-reduced-motion (bootstrap-shop.css), and the admin and
 * checkout pages are made of cards. A pointer left resting on one turns the next
 * click into a moving target; Playwright's retries then scroll the hub page until
 * the target sits under the hub's sticky header. So the pointer is parked on the
 * hub, outside the window, and the hub scrolled to the top, where the whole
 * window shows.
 */
export async function click(target: Locator, options?: Parameters<Locator["click"]>[0]) {
  await settlePointer(target.page());
  await target.click(options);
}

async function settlePointer(page: Page) {
  await page.mouse.move(0, 0);
  await page.evaluate(() => window.scrollTo(0, 0));
}

/** Reloads the hub page and waits for the demo window to be Live again. */
export async function reloadHub(page: Page) {
  await page.reload();
  await expect(page.getByTestId("demo-window")).toHaveAttribute("data-state", "ready", { timeout: 30_000 });
}

/**
 * The access token of the demo's admin session, kept current from the sign-in
 * and refresh responses the embedded site receives.
 */
export function trackSession(page: Page) {
  const session = { token: null as string | null };

  page.on("response", async (response) => {
    if (!/\/api\/v1\/auth\/(login|refresh)$/.test(response.url()) || response.status() !== 200) return;

    try {
      session.token = ((await response.json()) as { accessToken: string }).accessToken;
    } catch {
      // the page went away mid-read
    }
  });

  return session;
}

// ===============================
// Formatting, as the shop formats it
// ===============================

/** An amount in the shop's currency and locale (NZD, en-NZ: "$4.99"). */
export function money(value: number, settings: Pick<StoreSettings, "locale" | "currency">): string {
  return new Intl.NumberFormat(settings.locale, { style: "currency", currency: settings.currency }).format(value);
}

export function percent(rate: number, settings: Pick<StoreSettings, "locale">): string {
  return new Intl.NumberFormat(settings.locale, {
    style: "percent",
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(rate);
}

/** `yyyy-MM-dd`, `days` from today in `timeZone` — the value a date input takes. */
export function isoDate(days: number, timeZone: string): string {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(
    new Date(),
  );
  const date = new Date(`${today}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** A `yyyy-MM-dd` date as the shop prints it (en-NZ: "28/11/2026"). */
export function displayDate(iso: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, { dateStyle: "short", timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`));
}

export const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

// ===============================
// Reads through the API
// ===============================

export async function storeSettings(page: Page): Promise<StoreSettings> {
  const { status, body } = await api<StoreSettings>(page, "pharmacy", "/api/v1/store-settings");
  expect(status, "GET /store-settings").toBe(200);
  return body;
}

export async function categories(page: Page): Promise<Category[]> {
  const { status, body } = await api<Category[]>(page, "pharmacy", "/api/v1/item-promotions/categories/all");
  expect(status, "GET /categories/all").toBe(200);
  return body;
}

/**
 * The storefront grid's first page, requested exactly as the site requests it:
 * same page size, the visitor's time zone, and empty filters left out.
 */
export async function activeOffers(page: Page, filter: OfferFilter = {}, pageSize = 12): Promise<Paged<Offer>> {
  const timeZone = await demoFrame(page, "pharmacy").evaluate(() => Intl.DateTimeFormat().resolvedOptions().timeZone);

  const params = new URLSearchParams({ page: "1", pageSize: String(pageSize), timeZone });
  if (filter.search?.trim()) params.set("filter.search", filter.search.trim());
  if (filter.categoryId) params.set("filter.categoryId", String(filter.categoryId));
  if (filter.minPrice !== undefined) params.set("filter.minPrice", String(filter.minPrice));
  if (filter.maxPrice !== undefined) params.set("filter.maxPrice", String(filter.maxPrice));
  if (filter.sort && filter.sort !== "endingSoon") params.set("filter.sort", filter.sort);

  const { status, body } = await api<Paged<Offer> | null>(page, "pharmacy", `/api/v1/item-promotions/active?${params}`);
  expect(status, "GET /item-promotions/active").toBeLessThan(300);

  return body ?? { items: [], page: 1, pageSize, totalItems: 0, hasMore: false };
}

export async function offerById(page: Page, id: number): Promise<Offer> {
  const { status, body } = await api<Offer>(page, "pharmacy", `/api/v1/item-promotions/${id}`);
  expect(status, `GET /item-promotions/${id}`).toBe(200);
  return body;
}

// ===============================
// Writes through the API (admin token)
// ===============================

/**
 * Creates an offer the way the admin form does — multipart, with the image —
 * from inside the demo's origin. `api()` only sends JSON, hence this.
 */
export async function createOffer(
  page: Page,
  token: string,
  offer: {
    name: string;
    price: number;
    priceBefore: number;
    categoryId: number;
    dateStart: string;
    dateEnd: string;
    image: Buffer;
  },
): Promise<{ status: number; body: Offer }> {
  return demoFrame(page, "pharmacy").evaluate(
    async ({ url, token, offer, imageBase64 }) => {
      const bytes = Uint8Array.from(atob(imageBase64), (c) => c.charCodeAt(0));

      const form = new FormData();
      form.append("name", offer.name);
      form.append("price", String(offer.price));
      form.append("priceBefore", String(offer.priceBefore));
      form.append("image", new Blob([bytes], { type: "image/png" }), "offer.png");
      form.append("dateStart", offer.dateStart);
      form.append("dateEnd", offer.dateEnd);
      form.append("publish", "true");
      form.append("categoryId", String(offer.categoryId));
      form.append("productType", "default");

      const response = await fetch(url, {
        method: "POST",
        credentials: "include",
        headers: { Authorization: `Bearer ${token}` },
        body: form,
      });

      return { status: response.status, body: await response.json().catch(() => null) };
    },
    {
      url: `${PHARMACY_API}/api/v1/item-promotions`,
      token,
      offer: { ...offer, image: undefined },
      imageBase64: offer.image.toString("base64"),
    },
  );
}

/** Archives an offer unless it is already archived. Safe to call twice. */
export async function archiveOffer(page: Page, token: string, id: number) {
  const { status } = await api(page, "pharmacy", `/api/v1/item-promotions/${id}/archive`, { method: "PATCH", token });

  // 400 is "already archived".
  expect([200, 400], `archive #${id}`).toContain(status);
}

// ===============================
// Images
// ===============================

/**
 * A small, valid PNG of one colour, different every call — so an upload is a new
 * media asset rather than one the API recognises by its hash.
 */
export function png(size = 48): Buffer {
  const [r, g, b] = [0, 0, 0].map(() => Math.floor(Math.random() * 256));

  const chunk = (type: string, data: Buffer) => {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
    const checksum = Buffer.alloc(4);
    checksum.writeUInt32BE(crc32(body) >>> 0);
    return Buffer.concat([length, body, checksum]);
  };

  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8; // bit depth
  header[9] = 2; // truecolour

  const row = Buffer.alloc(1 + size * 3);
  for (let x = 0; x < size; x++) row.set([r, g, b], 1 + x * 3);
  const pixels = Buffer.concat(Array.from({ length: size }, () => row));

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(pixels)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

/**
 * Brings an element wholly into view, as someone looking at it would. The
 * storefront counts an offer as viewed only once half its card is on screen,
 * and a card is nearly as tall as the hub's demo window.
 */
export async function lookAt(target: Locator) {
  await settlePointer(target.page());
  await target.scrollIntoViewIfNeeded();
  await expect(target).toBeInViewport({ ratio: 0.9 });
}

/** Waits until an <img> has actually decoded a picture (not a broken icon). */
export async function expectImageLoaded(image: Locator) {
  await settlePointer(image.page());
  await image.scrollIntoViewIfNeeded();
  await expect
    .poll(() => image.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0), {
      message: "image decoded",
    })
    .toBe(true);
}

// ===============================
// The storefront grid
// ===============================

export function offerCards(frame: FrameLocator): Locator {
  return frame.locator("[data-promotion-id]");
}

export function offerCard(frame: FrameLocator, id: number): Locator {
  return frame.locator(`[data-promotion-id="${id}"]`);
}

/** What the grid shows, card by card. */
export async function gridOffers(frame: FrameLocator) {
  return offerCards(frame).evaluateAll((cards) =>
    cards.map((card) => ({
      id: Number(card.getAttribute("data-promotion-id")),
      name: card.querySelector("h5")?.textContent?.trim() ?? "",
      price: card.querySelector(".fw-bold")?.textContent?.trim() ?? "",
      priceBefore: card.querySelector(".text-decoration-line-through")?.textContent?.trim() ?? "",
    })),
  );
}

/**
 * Waits until the grid shows exactly the API's first page for `filter`, in the
 * API's order — both re-read on every poll.
 */
export async function expectGridToMatch(page: Page, frame: FrameLocator, filter: OfferFilter) {
  await expect
    .poll(
      async () => {
        const [shown, expected] = await Promise.all([gridOffers(frame), activeOffers(page, filter)]);
        const a = shown.map((o) => o.name);
        const b = expected.items.map((o) => o.name);
        return JSON.stringify(a) === JSON.stringify(b) ? "same" : `grid ${JSON.stringify(a)}\n api ${JSON.stringify(b)}`;
      },
      { message: `grid matches the API for ${JSON.stringify(filter)}` },
    )
    .toBe("same");
}

// ===============================
// Opening hours, computed as the shop computes them
// ===============================

function localParts(at: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(at);

  const find = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  const weekday = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(find("weekday")) + 1;

  return { weekday, minutes: (Number(find("hour")) % 24) * 60 + Number(find("minute")) };
}

const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};

/** Whether the shop's published hours say it is open at `at`, in its own time zone. */
function hoursSayOpen(settings: StoreSettings, at: Date): boolean {
  const { weekday, minutes } = localParts(at, settings.timeZone);
  return (settings.openingHours[String(weekday)] ?? []).some(
    (r) => minutes >= toMinutes(r.open) && minutes < toMinutes(r.close),
  );
}

/**
 * The first half-hour on `day` (`yyyy-MM-dd`, the shop's calendar) at which the
 * shop's hours say it is open — or closed — or null if there is none.
 */
export function momentOn(settings: StoreSettings, day: string, open: boolean): Date | null {
  const dayOf = (at: Date) =>
    new Intl.DateTimeFormat("en-CA", {
      timeZone: settings.timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(at);

  // Three UTC days around `day` cover its local hours in any time zone.
  const start = new Date(`${day}T00:00:00Z`).getTime() - 24 * 3_600_000;

  for (let step = 0; step < 144; step++) {
    const at = new Date(start + step * 30 * 60_000);
    if (dayOf(at) === day && hoursSayOpen(settings, at) === open) return at;
  }

  return null;
}

/**
 * Public holidays as Nager.Date (the third-party calendar the contact page
 * reads) returns them for New Zealand. Pinned here so the contact tests depend
 * neither on the internet nor on today's date. Entries copied from
 * https://date.nager.at/api/v3/PublicHolidays/2026/NZ.
 */
export const NZ_HOLIDAYS_2026 = [
  {
    date: "2026-11-30",
    localName: "Chatham Islands Anniversary Day",
    name: "Chatham Islands Anniversary Day",
    countryCode: "NZ",
    fixed: false,
    global: false,
    counties: ["NZ-CIT"],
    launchYear: null,
    types: ["Public"],
  },
  {
    date: "2026-11-30",
    localName: "Westland Anniversary Day",
    name: "Westland Anniversary Day",
    countryCode: "NZ",
    fixed: false,
    global: false,
    counties: ["NZ-WTC"],
    launchYear: null,
    types: ["Public"],
  },
  {
    date: "2026-12-25",
    localName: "Christmas Day",
    name: "Christmas Day",
    countryCode: "NZ",
    fixed: false,
    global: true,
    counties: null,
    launchYear: null,
    types: ["Public"],
  },
  {
    date: "2026-12-28",
    localName: "Boxing Day",
    name: "Boxing Day",
    countryCode: "NZ",
    fixed: false,
    global: true,
    counties: null,
    launchYear: null,
    types: ["Public"],
  },
];

export async function pinHolidays(page: Page) {
  await page.route("https://date.nager.at/api/v3/PublicHolidays/**", (route) =>
    route.fulfill({ json: NZ_HOLIDAYS_2026 }),
  );
}
