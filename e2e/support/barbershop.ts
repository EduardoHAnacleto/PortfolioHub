import { expect, type Browser, type FrameLocator, type Page, type TestInfo } from "@playwright/test";
import { api, demoFrame } from "./hub";

// Helpers for driving the BarberShop demo inside the hub. Everything goes
// through the embedded site: the UI in its frame, and the API with fetch()
// from the frame's own origin (see `api` in hub.ts).

export const SHOP_TIME_ZONE = "Pacific/Auckland";

/** The shared demo logins, as GET /api/demo publishes them. */
export const DEMO_LOGINS = {
  admin: { email: "admin@barbershop.com", password: "Admin@123", role: "Admin", label: "Admin", home: "/admin" },
  barber: { email: "carlos@barbershop.com", password: "Worker@123", role: "User", label: "Barber", home: "/worker" },
  client: { email: "client@barbershop.com", password: "Client@123", role: "Client", label: "Client", home: "/my" },
} as const;

export type DemoLogin = (typeof DEMO_LOGINS)[keyof typeof DEMO_LOGINS];

// ── API shapes (only the fields the specs read) ─────────────────────────────

export interface Service {
  id: number;
  name: string;
  description: string;
  duration: number;
  price: number;
}

export interface Worker {
  id: number;
  name: string;
  position: string;
  email?: string;
  providedServices: Array<{ id: number; name: string }>;
}

export interface Customer {
  id: number;
  name: string;
  email: string;
  phoneNumber: string;
}

export const Status = { Scheduled: 0, OnGoing: 1, Completed: 2, Cancelled: 3, Deleted: 4 } as const;

export interface Appointment {
  id: number;
  customerId: number;
  customerName: string;
  workerId: number;
  workerName: string;
  serviceId: number;
  serviceName: string;
  scheduledFor: string;
  status: number;
}

export interface User {
  id: number;
  email: string;
  userRole: number;
  isActive: boolean;
  workerId?: number | null;
  customerId?: number | null;
  lockoutEnd?: string | null;
}

// ── API ─────────────────────────────────────────────────────────────────────

/**
 * Calls the BarberShop API from the demo's frame and fails with the status
 * and body when the answer is not a 2xx, so a broken call says what broke.
 */
export async function call<T>(
  page: Page,
  path: string,
  init: { method?: string; body?: unknown; token?: string } = {},
): Promise<T> {
  const res = await api<T>(page, "barbershop", path, init);
  expect(
    res.status >= 200 && res.status < 300,
    `${init.method ?? "GET"} ${path} answered ${res.status}: ${JSON.stringify(res.body)}`,
  ).toBe(true);
  return res.body;
}

// One token per login for the whole worker process: the API allows 30 auth
// requests per minute per IP, for every visitor behind it.
const tokens = new Map<string, string>();

/** A bearer token for a demo login, signed in for once per worker. */
export async function tokenFor(page: Page, login: DemoLogin): Promise<string> {
  const cached = tokens.get(login.email);
  if (cached) return cached;
  const { token } = await call<{ token: string }>(page, "/api/auth/login", {
    method: "POST",
    body: { email: login.email, password: login.password },
  });
  tokens.set(login.email, token);
  return token;
}

/**
 * The token the demo itself holds for whoever is signed in inside the frame:
 * its `bs_token` cookie. Lets a spec ask the API what that visitor may see,
 * without signing in a second time.
 */
export async function sessionToken(page: Page): Promise<string> {
  const origin = new URL(demoFrame(page, "barbershop").url()).origin;
  const cookie = (await page.context().cookies(origin)).find((c) => c.name === "bs_token");
  expect(cookie?.value, `no bs_token cookie for ${origin}: nobody is signed in to the demo`).toBeTruthy();
  return cookie!.value;
}

// ── The shop's clock ────────────────────────────────────────────────────────

function shopParts(at = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: SHOP_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(at);
  const get = (type: string) => parts.find((p) => p.type === type)!.value;
  return {
    date: `${get("year")}-${get("month")}-${get("day")}`,
    time: `${get("hour")}:${get("minute")}:${get("second")}`,
  };
}

/** A calendar day in the shop's zone, `days` from today: "YYYY-MM-DD". */
export function shopDate(days = 0): string {
  const d = new Date(`${shopParts().date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** The shop's wall-clock time now, without offset, as the API reads it. */
export function shopNow(): string {
  const { date, time } = shopParts();
  return `${date}T${time}`;
}

// ── Finding something bookable ──────────────────────────────────────────────

export interface Opening {
  service: Service;
  worker: Worker;
  date: string;
  slots: string[];
}

/**
 * The first service, barber and day, from tomorrow on, with a free slot, as
 * the availability endpoint (the same one the booking page reads) reports it.
 * From tomorrow so that no slot can slip into the past, or under the
 * same-day lead time, while a test is using it.
 */
export async function findOpening(page: Page, days = 14): Promise<Opening> {
  const services = await call<Service[]>(page, "/api/services/all");
  for (const service of services) {
    const workers = await call<Worker[]>(page, `/api/workers/by-service/${service.id}`);
    for (const worker of workers) {
      for (let day = 1; day <= days; day++) {
        const date = shopDate(day);
        const { slots } = await call<{ isOpen: boolean; slots: string[] }>(
          page,
          `/api/workers/${worker.id}/availability?date=${date}&serviceId=${service.id}`,
        );
        if (slots.length > 0) return { service, worker, date, slots };
      }
    }
  }
  throw new Error(`No service has a free slot with any barber in the next ${days} days`);
}

// ── The demo-logins panel ───────────────────────────────────────────────────

/** The demo's own "Portfolio demo" panel, with one-click sign-in per role. */
export function demoPanel(frame: FrameLocator) {
  return frame.getByRole("region", { name: "Portfolio demo" });
}

/** Opens the panel if a previous test collapsed it in this tab. */
export async function showDemoPanel(frame: FrameLocator): Promise<void> {
  const pill = frame.getByRole("button", { name: "Show demo logins" });
  await expect(demoPanel(frame).or(pill)).toBeVisible();
  if (await pill.isVisible()) await pill.click();
  await expect(demoPanel(frame)).toBeVisible();
}

/**
 * Collapses the panel. It floats over the bottom-right of the frame, where
 * the booking wizard's Continue button and the admin dialogs' Save buttons
 * also sit; a visitor closes it the same way.
 */
export async function hideDemoPanel(frame: FrameLocator): Promise<void> {
  await demoPanel(frame).getByRole("button", { name: "Hide demo logins" }).click();
  await expect(frame.getByRole("button", { name: "Show demo logins" })).toBeVisible();
}

/** One click on the panel's "Sign in" for a role, as a visitor would. */
export async function signInWithPanel(frame: FrameLocator, login: DemoLogin): Promise<void> {
  await showDemoPanel(frame);
  const panel = demoPanel(frame);
  // The accounts come from GET /api/demo; wait for them before clicking.
  await expect(panel.getByText(`${login.email} / ${login.password}`)).toBeVisible();
  await panel.getByTestId(`demo-signin-${login.role}`).click();
  await expect(panel.getByTestId(`demo-signin-${login.role}`)).toHaveText("Signed in");
}

// ── Pages shared by the tests of a describe block ───────────────────────────

/**
 * A fresh visitor (own context: cookies, storage) with the project's options
 * — locale, time zone, viewport, base URL — for a page a describe block
 * signs in once and reuses, to stay well inside the auth rate limit.
 */
export async function newVisitor(browser: Browser, testInfo: TestInfo): Promise<Page> {
  const { baseURL, locale, timezoneId, viewport, userAgent, deviceScaleFactor } = testInfo.project.use;
  const context = await browser.newContext({ baseURL, locale, timezoneId, viewport, userAgent, deviceScaleFactor });
  return context.newPage();
}

// ── Cleaning up ─────────────────────────────────────────────────────────────

/**
 * Takes back every active booking (Scheduled or On Going) of a customer this
 * spec created, by name, as admin.
 *
 * Bookings are never hard-deleted in this app: DELETE marks one Deleted,
 * which frees its slot and takes it off every calendar. The customer row then
 * stays (a customer with bookings can't be deleted), named so nobody mistakes
 * it for a real one, until the demo's next data reset.
 */
export async function cancelBookingsOf(page: Page, adminToken: string, customerName: string): Promise<number[]> {
  const all = await call<Appointment[]>(page, "/api/appointments/all", { token: adminToken });
  const active = all.filter(
    (a) => a.customerName === customerName && (a.status === Status.Scheduled || a.status === Status.OnGoing),
  );
  for (const a of active) {
    await call(page, `/api/appointments/${a.id}`, { method: "DELETE", token: adminToken });
  }
  return active.map((a) => a.id);
}

/** Deletes every service this spec created with that name, as admin. */
export async function deleteServicesNamed(page: Page, adminToken: string, name: string): Promise<void> {
  const all = await call<Service[]>(page, "/api/services/all");
  for (const s of all.filter((s) => s.name.startsWith(name))) {
    await call(page, `/api/services/${s.id}`, { method: "DELETE", token: adminToken });
  }
}

/** "Visitor e2e abc123" → "visitor.e2e.abc123@example.com" */
export function emailFor(name: string): string {
  return `${name.toLowerCase().replace(/[^a-z0-9]+/g, ".")}@example.com`;
}

/** "$35.00", as the site prints prices. */
export function price(value: number): string {
  return `$${value.toFixed(2)}`;
}
