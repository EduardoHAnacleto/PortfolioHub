import { expect, test, type FrameLocator, type Locator, type Page } from "@playwright/test";
import { demoFrame, openDemo, unique } from "./support/hub";
import {
  DEMO_LOGINS,
  Status,
  call,
  cancelBookingsOf,
  deleteServicesNamed,
  demoPanel,
  emailFor,
  findOpening,
  hideDemoPanel,
  newVisitor,
  price,
  sessionToken,
  shopNow,
  signInWithPanel,
  tokenFor,
  type Appointment,
  type Customer,
  type Service,
  type User,
  type Worker,
} from "./support/barbershop";

// The BarberShop demo end to end, as a recruiter meets it: inside the hub's
// demo window, never on its own site. Every click lands in the iframe, and
// every API call is a fetch() from the demo's own origin, so framing, CORS,
// the API URL baked into the static build, the session cookie and the
// SignalR hubs are all exercised exactly as a visitor's browser does.
//
// The demo is shared and seeded: tests compare what the UI shows with what
// the API says right now, never with seed counts, and remove whatever they
// create, also when they fail. Bookings are the one exception the app
// imposes: it never hard-deletes them (removing one marks it Deleted and
// frees the slot), and a customer with bookings can't be deleted, so each
// booking test leaves its "… e2e …" customer and a Deleted booking behind
// until the demo's next data reset.

// ── Public site ───────────────────────────────────────────────────────────────

test.describe("public site", { tag: "@demos" }, () => {
  test("landing: shop name, open or closed now, services with prices and the team, as the API has them", async ({
    page,
  }) => {
    const { frame } = await openDemo(page, "barbershop");

    await expect(frame.getByRole("banner").getByRole("link", { name: /BarberShop$/ })).toBeVisible();
    await expect(frame.getByRole("heading", { level: 1, name: "Premium Barbershop" })).toBeVisible();

    // Open or closed on the shop's clock, as the API decides it.
    const { isOpen } = await call<{ isOpen: boolean }>(page, `/api/working-hours/is-open?dateTime=${shopNow()}`);
    await expect(frame.getByText(isOpen ? "Open Now" : "Closed", { exact: true })).toBeVisible();

    const services = await call<Service[]>(page, "/api/services/all");
    expect(services.length, "the shop offers no service").toBeGreaterThan(0);
    for (const service of services) {
      const card = frame
        .locator("#services .card")
        .filter({ has: frame.getByRole("heading", { name: service.name, exact: true }) });
      await expect(card, service.name).toContainText(price(service.price));
      await expect(card.getByRole("link", { name: "Book this service" })).toHaveAttribute(
        "href",
        `/book?serviceId=${service.id}`,
      );
    }

    const workers = await call<Worker[]>(page, "/api/workers/all");
    expect(workers.length, "the shop has no barber").toBeGreaterThan(0);
    for (const worker of workers) {
      const card = frame
        .locator("#team .card")
        .filter({ has: frame.getByRole("heading", { name: worker.name, exact: true }) });
      await expect(card, worker.name).toContainText(worker.position);
    }
  });

  test("about: the shop's story and where to find it", async ({ page }) => {
    const { frame, context } = await openDemo(page, "barbershop");

    await frame.getByRole("banner").getByRole("link", { name: "About", exact: true }).click();

    await expect(frame.getByRole("heading", { level: 1, name: "About Us" })).toBeVisible();
    await expect(frame.getByRole("heading", { name: "Our Story" })).toBeVisible();
    await expect(frame.getByText(/Founded with a passion for the craft, BarberShop/)).toBeVisible();
    await expect(frame.getByRole("heading", { name: "Location & Contact" })).toBeVisible();
    expect(new URL(context().url()).pathname).toBe("/about");
  });

  test("switches to Portuguese and back to English", async ({ page }) => {
    const { frame, context } = await openDemo(page, "barbershop");
    await expect(frame.getByRole("heading", { level: 1, name: "Premium Barbershop" })).toBeVisible();

    await frame.getByRole("link", { name: "Português (Brasil)" }).click();

    await expect(frame.getByRole("heading", { level: 1, name: "Barbearia Premium" })).toBeVisible();
    await expect(frame.getByRole("link", { name: "Agendar Agora" })).toBeVisible();
    await expect(frame.getByRole("banner").getByRole("link", { name: "Serviços", exact: true })).toBeVisible();
    await expect(frame.locator("html")).toHaveAttribute("lang", "pt-BR");
    expect(new URL(context().url()).pathname).toMatch(/^\/pt-BR/);

    await frame.getByRole("link", { name: "English" }).click();

    await expect(frame.getByRole("heading", { level: 1, name: "Premium Barbershop" })).toBeVisible();
    await expect(frame.getByRole("link", { name: "Book Now" })).toBeVisible();
    await expect(frame.locator("html")).toHaveAttribute("lang", "en");
    expect(new URL(context().url()).pathname).not.toMatch(/^\/pt-BR/);
  });

  test("in Portuguese, the open/closed status above the headline is Portuguese too", async ({ page }) => {
    // The banner used to hard-code its text in English, so /pt-BR showed the
    // shop's status in English right above "Barbearia Premium" (fixed in
    // BarberShop-Demo f0d4496).
    const { frame } = await openDemo(page, "barbershop");
    await frame.getByRole("link", { name: "Português (Brasil)" }).click();
    await expect(frame.getByRole("heading", { level: 1, name: "Barbearia Premium" })).toBeVisible();

    const status = frame
      .locator("section")
      .filter({ has: frame.getByRole("heading", { level: 1 }) })
      .locator(".badge");
    await expect(status).toBeVisible();
    await expect(status).toHaveText(/Aberto agora|Fechado/);
    await expect(status.locator("xpath=..")).not.toContainText(/Open Now|Closed|Closes at|Opens at|Check back later/, {
      timeout: 5_000,
    });
  });
});

// ── Booking without an account ────────────────────────────────────────────────

test.describe("booking", { tag: "@demos" }, () => {
  test("a visitor books without an account and gets a booking number", async ({ page }) => {
    const { frame, context } = await openDemo(page, "barbershop");
    await hideDemoPanel(frame);

    // What to book: the first service, barber and day (from tomorrow, on the
    // shop's clock) the availability endpoint has a free slot for.
    const { service, worker, date, slots } = await findOpening(page);
    const visitor = unique("Visitor");
    const admin = await tokenFor(page, DEMO_LOGINS.admin);

    try {
      await frame.getByRole("link", { name: "Book Now" }).click();
      await expect(frame.getByRole("heading", { level: 1, name: "Book an Appointment" })).toBeVisible();

      // 1. Service.
      const serviceCard = frame
        .locator("button.card")
        .filter({ has: frame.getByRole("heading", { name: service.name, exact: true }) });
      await expect(serviceCard).toContainText(price(service.price));
      await serviceCard.click();
      await frame.getByRole("button", { name: /Continue/ }).click();

      // 2. Barber, day and time. The grid offers what the API offers.
      await frame.locator("button.card").filter({ hasText: worker.name }).click();
      await frame.getByLabel("Appointment date").fill(date);
      const slotButtons = frame.getByRole("button", { name: /^\d{2}:\d{2}$/ });
      await expect(slotButtons).toHaveText(slots);
      const slot = slots[0]!;
      await slotButtons.first().click();
      await frame.getByRole("button", { name: /Continue/ }).click();

      // 3. Summary and the visitor's details.
      await expect(frame.getByRole("heading", { name: "Booking Summary" })).toBeVisible();
      const summary = frame.locator(".card").filter({ hasText: "Booking Summary" });
      await expect(summary).toContainText(service.name);
      await expect(summary).toContainText(worker.name);
      await expect(summary).toContainText(slot);
      await frame.getByLabel(/Full Name/).fill(visitor);
      await frame.getByLabel(/^Email/).fill(emailFor(visitor));
      await frame.getByLabel("Phone").fill("+64 21 000 0000");
      await frame.getByRole("button", { name: "Confirm Booking" }).click();

      // Confirmed, with a booking number.
      await expect(frame.getByRole("heading", { level: 1, name: "Booking Confirmed!" })).toBeVisible();
      const number = frame.getByText("Appointment #", { exact: true }).locator("xpath=following-sibling::p");
      await expect(number).toHaveText(/^\d+$/);
      const id = Number(await number.textContent());
      expect(new URL(context().url()).searchParams.get("appointmentId")).toBe(String(id));

      // The shop has it, exactly as booked.
      const booked = await call<Appointment>(page, `/api/appointments/${id}`, { token: admin });
      expect(booked).toMatchObject({
        customerName: visitor,
        workerId: worker.id,
        serviceId: service.id,
        status: Status.Scheduled,
      });
      expect(booked.scheduledFor).toMatch(new RegExp(`^${date}T${slot}`));
      const after = await call<{ slots: string[] }>(
        page,
        `/api/workers/${worker.id}/availability?date=${date}&serviceId=${service.id}`,
      );
      expect(after.slots, "the booked slot is still offered").not.toContain(slot);

      // Removed again by the admin: the booking is marked Deleted and its
      // slot is offered again.
      await call(page, `/api/appointments/${id}`, { method: "DELETE", token: admin });
      expect((await call<Appointment>(page, `/api/appointments/${id}`, { token: admin })).status).toBe(Status.Deleted);
      const freed = await call<{ slots: string[] }>(
        page,
        `/api/workers/${worker.id}/availability?date=${date}&serviceId=${service.id}`,
      );
      expect(freed.slots, "the slot of the removed booking is not offered again").toContain(slot);
    } finally {
      await cleanUp("the visitor's booking", () => cancelBookingsOf(page, admin, visitor));
    }
  });
});

// ── Demo logins panel ─────────────────────────────────────────────────────────

test.describe("demo logins panel", { tag: "@demos" }, () => {
  test("lists the published logins and signs in as each role with one click", async ({ page }) => {
    const { frame, context } = await openDemo(page, "barbershop");
    const panel = demoPanel(frame);

    const info = await call<{ accounts: Array<{ email: string; password: string; role: string }> }>(
      page,
      "/api/demo",
    );
    for (const account of info.accounts) {
      await expect(panel.getByText(`${account.email} / ${account.password}`)).toBeVisible();
    }
    await expect(panel.getByText(/^Data resets every \d+ h — next in/)).toBeVisible();

    const path = () => new URL(context().url()).pathname;

    await signInWithPanel(frame, DEMO_LOGINS.admin);
    await expect(frame.getByRole("heading", { level: 1, name: "Dashboard" })).toBeVisible();
    await expect(frame.getByTestId("admin-sidebar")).toContainText(DEMO_LOGINS.admin.email);
    expect(path()).toBe("/admin");

    await signInWithPanel(frame, DEMO_LOGINS.barber);
    await expect(frame.getByRole("heading", { level: 1, name: "My Schedule" })).toBeVisible();
    await expect(frame.getByRole("banner").getByText(DEMO_LOGINS.barber.email, { exact: true })).toBeVisible();
    expect(path()).toBe("/worker");

    await signInWithPanel(frame, DEMO_LOGINS.client);
    await expect(frame.getByRole("heading", { level: 1, name: "My Account" })).toBeVisible();
    await expect(frame.getByRole("banner").getByText(DEMO_LOGINS.client.email, { exact: true })).toBeVisible();
    expect(path()).toBe("/my");

    // Only the account in use reads "Signed in".
    await expect(panel.getByTestId("demo-signin-Admin")).toHaveText("Sign in");
    await expect(panel.getByTestId("demo-signin-User")).toHaveText("Sign in");
  });
});

// ── Admin ─────────────────────────────────────────────────────────────────────

test.describe("admin", { tag: "@demos" }, () => {
  // One admin page for the block, signed in once with the demo panel, to
  // stay well inside the auth rate limit. Each test reaches its page from
  // the sidebar, so none depends on where the previous one left off.
  let page: Page;
  let frame: FrameLocator;

  test.beforeAll(async ({ browser }, testInfo) => {
    page = await newVisitor(browser, testInfo);
    ({ frame } = await openDemo(page, "barbershop"));
    await signInWithPanel(frame, DEMO_LOGINS.admin);
    await expect(frame.getByRole("heading", { level: 1, name: "Dashboard" })).toBeVisible();
    await hideDemoPanel(frame);
  });

  test.afterAll(async () => {
    await page?.context().close();
  });

  async function open(section: string, heading = section) {
    await frame.getByTestId("admin-sidebar").getByRole("link", { name: section, exact: true }).click();
    await expect(frame.getByRole("heading", { level: 1, name: heading })).toBeVisible();
  }

  test("dashboard: 30-day revenue, the KPIs, both charts and the live indicator", async () => {
    await open("Dashboard");

    // Live: the page holds a SignalR connection to the API through the proxy.
    await expect(frame.getByTestId("signalr-indicator")).toHaveText("Live");

    const kpi = (label: string) => frame.locator(".card").filter({ has: frame.getByText(label, { exact: true }) });
    await expect.poll(() => amountIn(kpi("Revenue (30d)")), { message: "30-day revenue" }).toBeGreaterThan(0);
    await expect.poll(() => amountIn(kpi("Workers")), { message: "workers" }).toBeGreaterThan(0);
    await expect.poll(() => amountIn(kpi("Customers")), { message: "customers" }).toBeGreaterThan(0);

    const { isOpen } = await call<{ isOpen: boolean }>(page, `/api/working-hours/is-open?dateTime=${shopNow()}`);
    await expect(frame.getByText(isOpen ? "Shop Open" : "Shop Closed", { exact: true })).toBeVisible();

    for (const heading of ["Appointments — last 7 days", "Services distribution"]) {
      const canvas = frame
        .locator(".card")
        .filter({ has: frame.getByRole("heading", { name: heading }) })
        .locator("canvas");
      await expect(canvas, `${heading}: no chart`).toBeVisible();
      await expect.poll(() => painted(canvas), { message: `${heading}: nothing drawn` }).toBe(true);
    }

    await expect(frame.getByRole("heading", { name: "Top services by revenue" })).toBeVisible();
    await expect(frame.getByRole("heading", { name: "Recent activity" })).toBeVisible();
  });

  test("appointments: the shop's bookings, filtered by status", async () => {
    await open("Appointments");

    const rows = frame.locator("tbody tr");
    await expect(rows.first().getByRole("checkbox")).toBeVisible();
    await expect(frame.getByText(/Showing \d+ of \d+/)).toBeVisible();

    // The month of history: completed visits, and only those once filtered.
    await frame.getByLabel("Filter by status").selectOption({ label: "Completed" });
    await expect(rows.first().locator(".badge")).toHaveText("Completed");
    await expect(frame.locator("tbody .badge").filter({ hasNotText: /^Completed$/ })).toHaveCount(0);
  });

  test("services: create, edit and delete one of your own", async () => {
    const token = await sessionToken(page);
    const name = unique("Svc");
    await open("Services");

    try {
      await frame.getByRole("button", { name: "New service" }).click();
      const create = frame.getByRole("dialog", { name: "New service" });
      await create.getByLabel(/^Name/).fill(name);
      await create.getByLabel("Description").fill("Created by the PortfolioHub E2E suite.");
      await create.getByLabel("Duration (minutes)").fill("25");
      await create.getByLabel("Price ($)").fill("33.50");
      await create.getByRole("button", { name: "Save" }).click();
      await expect(create).toBeHidden();
      await expect(toast(frame, "Service created")).toBeVisible();

      await frame.getByPlaceholder("Search name, description…").fill(name);
      const row = frame.getByRole("row").filter({ hasText: name });
      await expect(row).toContainText("25min");
      await expect(row).toContainText("$33.50");
      // The public site reads the same catalogue.
      const created = (await call<Service[]>(page, "/api/services/all")).find((s) => s.name === name);
      expect(created).toMatchObject({ duration: 25, price: 33.5 });

      await row.getByRole("button", { name: "Edit service" }).click();
      const edit = frame.getByRole("dialog", { name: "Edit service" });
      await expect(edit.getByLabel(/^Name/)).toHaveValue(name);
      await edit.getByLabel("Duration (minutes)").fill("40");
      await edit.getByLabel("Price ($)").fill("38");
      await edit.getByRole("button", { name: "Save" }).click();
      await expect(edit).toBeHidden();
      await expect(toast(frame, "Service updated")).toBeVisible();
      await expect(row).toContainText("40min");
      await expect(row).toContainText("$38.00");

      await row.getByRole("button", { name: "Remove service" }).click();
      const remove = frame.getByRole("dialog", { name: "Remove service" });
      await expect(remove).toContainText(`Remove ${name}?`);
      await remove.getByRole("button", { name: "Remove" }).click();
      await expect(toast(frame, "Service removed")).toBeVisible();
      await expect(frame.getByText("No services found")).toBeVisible();
      const left = (await call<Service[]>(page, "/api/services/all")).filter((s) => s.name === name);
      expect(left).toEqual([]);
    } finally {
      await cleanUp("the test service", () => deleteServicesNamed(page, token, name));
    }
  });

  test("workers and customers: the lists show the shop's records", async () => {
    const token = await sessionToken(page);

    const workers = await call<Worker[]>(page, "/api/workers/all", { token });
    expect(workers.length).toBeGreaterThan(0);
    await open("Workers");
    const searchWorkers = frame.getByPlaceholder("Search name, position, email…");
    for (const worker of workers.slice(0, 5)) {
      await searchWorkers.fill(worker.name);
      const row = frame.getByRole("row").filter({ hasText: worker.name }).first();
      await expect(row, worker.name).toContainText(worker.email!);
      await expect(row, worker.name).toContainText(worker.position);
    }

    const customers = await call<Customer[]>(page, "/api/customers/all", { token });
    expect(customers.length).toBeGreaterThan(0);
    await open("Customers");
    const searchCustomers = frame.getByPlaceholder("Search name, email…");
    const sample = [customers[0]!, customers[Math.floor(customers.length / 2)]!, customers[customers.length - 1]!];
    for (const customer of sample) {
      await searchCustomers.fill(customer.email);
      const row = frame.getByRole("row").filter({ hasText: customer.email }).filter({ hasText: customer.name });
      await expect(row.first(), customer.email).toBeVisible();
    }
  });

  test("reviews: the customers' ratings and comments", async () => {
    const token = await sessionToken(page);
    const reviews = await call<
      Array<{ customerName: string; workerName: string; serviceName: string; rating: number; comment: string }>
    >(page, "/api/reviews/all", { token });
    expect(reviews.length, "no review in the shop").toBeGreaterThan(0);

    await open("Reviews");
    await expect(frame.locator("tbody tr").first().getByRole("img", { name: /out of 5 stars/ })).toBeVisible();

    const review = reviews.find((r) => r.comment) ?? reviews[0]!;
    await frame.getByPlaceholder("Search customer, worker, service…").fill(review.customerName);
    const row = frame
      .getByRole("row")
      .filter({ hasText: review.customerName })
      .filter({ hasText: review.workerName })
      .filter({ hasText: review.comment || "—" });
    await expect(row.first()).toBeVisible();
    await expect(row.first().getByRole("img", { name: `${review.rating.toFixed(1)} out of 5 stars` })).toBeVisible();
  });

  test("schedule: the shop's weekly hours, as the API has them", async () => {
    const days = await call<
      Array<{ dayOfWeek: number; isOpen: boolean; openTime: string | null; closeTime: string | null }>
    >(page, "/api/working-hours/schedule");
    expect(days).toHaveLength(7);

    await open("Schedule");
    await expect(frame.getByRole("heading", { name: "Weekly hours" })).toBeVisible();
    for (const day of days) {
      const label = DAY_NAMES[day.dayOfWeek]!;
      const toggle = frame.getByLabel(`Toggle ${label} open`);
      if (day.isOpen) {
        await expect(toggle, label).toBeChecked();
        await expect(frame.getByLabel(`${label} opening time`)).toHaveValue(day.openTime!.slice(0, 5));
        await expect(frame.getByLabel(`${label} closing time`)).toHaveValue(day.closeTime!.slice(0, 5));
      } else {
        await expect(toggle, label).not.toBeChecked();
      }
    }
    await expect(frame.getByRole("heading", { name: "Exceptional closures" })).toBeVisible();
  });

  test("worker schedules: a barber's own days, over the shop's", async () => {
    const workers = await call<Worker[]>(page, "/api/workers/all");
    // A barber with days of their own if there is one (the seed gives two).
    let chosen: { worker: Worker; days: Array<{ dayOfWeek: number; isOpen: boolean }> } | undefined;
    for (const worker of workers) {
      const days = await call<Array<{ dayOfWeek: number; isOpen: boolean }>>(
        page,
        `/api/workers/${worker.id}/schedule`,
      );
      chosen = { worker, days };
      if (days.length > 0) break;
    }
    expect(chosen, "no barber").toBeDefined();
    const { worker, days } = chosen!;

    await open("Worker Schedules", "Worker schedules");
    await frame.getByLabel("Worker", { exact: true }).selectOption({ label: worker.name });

    const rows = frame.locator("tbody tr");
    await expect(rows).toHaveCount(7);
    await expect(rows.filter({ hasText: "Custom" })).toHaveCount(days.length);
    for (const day of days) {
      const label = DAY_NAMES[day.dayOfWeek]!;
      await expect(rows.filter({ hasText: label }), label).toContainText("Custom");
      const toggle = frame.getByLabel(`Toggle ${label} open`);
      await (day.isOpen ? expect(toggle).toBeChecked() : expect(toggle).not.toBeChecked());
    }
  });

  test("users: the three demo logins, with their roles", async () => {
    await open("Users");
    const search = frame.getByPlaceholder("Search email…");
    for (const [login, role] of [
      [DEMO_LOGINS.admin, "Admin"],
      [DEMO_LOGINS.barber, "User"],
      [DEMO_LOGINS.client, "Client"],
    ] as const) {
      await search.fill(login.email);
      const row = userRow(frame, login.email);
      await expect(row).toHaveCount(1);
      await expect(row.locator(".badge").first()).toHaveText(role);
      await expect(row).toContainText("Active");
    }
  });

  test("a demo account can't be edited: the save is refused and the account is untouched", async () => {
    const token = await sessionToken(page);
    const carlos = async () =>
      (await call<User[]>(page, "/users/all", { token })).find((u) => u.email === DEMO_LOGINS.barber.email);
    const before = await carlos();
    expect(before).toBeDefined();

    await open("Users");
    await frame.getByPlaceholder("Search email…").fill(DEMO_LOGINS.barber.email);
    await userRow(frame, DEMO_LOGINS.barber.email).getByRole("button", { name: "Edit user" }).click();

    const dialog = frame.getByRole("dialog", { name: "Edit user" });
    await expect(dialog.getByLabel("Email", { exact: true })).toHaveValue(DEMO_LOGINS.barber.email);
    // Saved as it is, so that even a guard that let it through would change
    // nothing; the guard refuses any change to a demo account.
    await dialog.getByRole("button", { name: "Save" }).click();

    const refusal = /Demo accounts are shared by every visitor, so they can't be changed or deleted/;
    await expect(toast(frame, refusal)).toBeVisible();
    await expect(dialog, "the dialog closes only when a save succeeds").toBeVisible();
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(dialog).toBeHidden();

    const after = await carlos();
    expect(after).toEqual(before);
  });

  test("real time: a booking made elsewhere appears in the open list without a reload", async () => {
    const token = await sessionToken(page);
    const name = unique("Walk-in");
    await open("Appointments");

    const search = frame.getByRole("searchbox", { name: "Search appointments" });
    await search.fill(name);
    await expect(frame.getByText("No appointments found")).toBeVisible();

    // A mark on this document: a reload would lose it.
    const demo = demoFrame(page, "barbershop");
    await demo.evaluate(() => ((window as unknown as { e2eMark: string }).e2eMark = "no reload"));

    try {
      // Booked by someone else: straight at the API, not through this page.
      const { service, worker, date, slots } = await findOpening(page);
      const customer = await call<Customer>(page, "/api/customers", {
        method: "POST",
        token,
        body: { name, email: emailFor(name), phoneNumber: "+64 21 000 0000" },
      });
      const booked = await call<Appointment>(page, "/api/appointments", {
        method: "POST",
        token,
        body: {
          customerId: customer.id,
          workerId: worker.id,
          serviceId: service.id,
          scheduledFor: `${date}T${slots[0]}:00`,
          status: Status.Scheduled,
        },
      });

      // Pushed over SignalR: the list refetches by itself.
      const row = frame.getByRole("row").filter({ hasText: name });
      await expect(row).toContainText(worker.name);
      await expect(row).toContainText(service.name);
      await expect(row.locator(".badge")).toHaveText("Scheduled");
      expect(await demo.evaluate(() => (window as unknown as { e2eMark?: string }).e2eMark)).toBe("no reload");

      // And the admin takes it back from the same list.
      await row.getByRole("button", { name: "Cancel appointment" }).click();
      const dialog = frame.getByRole("dialog", { name: "Cancel appointment" });
      await expect(dialog).toContainText(`This will cancel ${name}'s appointment with ${worker.name}.`);
      await dialog.getByRole("button", { name: "Cancel appointment" }).click();
      await expect(toast(frame, "Appointment cancelled")).toBeVisible();
      await expect(row.locator(".badge")).toHaveText("Deleted");
      expect((await call<Appointment>(page, `/api/appointments/${booked.id}`, { token })).status).toBe(
        Status.Deleted,
      );
    } finally {
      await cleanUp("the walk-in booking", () => cancelBookingsOf(page, token, name));
    }
  });
});

// ── Barber portal ─────────────────────────────────────────────────────────────

test.describe("barber portal", { tag: "@demos" }, () => {
  test("the barber sees their own schedule: upcoming visits and history", async ({ page }) => {
    const { frame } = await openDemo(page, "barbershop");
    await signInWithPanel(frame, DEMO_LOGINS.barber);
    await expect(frame.getByRole("heading", { level: 1, name: "My Schedule" })).toBeVisible();

    // What the API gives Carlos himself, with the token the demo holds.
    const token = await sessionToken(page);
    const me = await call<User>(page, "/users/me", { token });
    expect(me.workerId, "Carlos's account has no worker profile").toBeTruthy();
    const worker = await call<Worker>(page, `/api/workers/${me.workerId}`);

    const section = (name: string) =>
      frame.locator("section").filter({ has: frame.getByRole("heading", { level: 2, name, exact: true }) });
    const count = (name: string) => section(name).locator(".badge").first();

    // Polled, with the API re-read each time: the page and the API agree once
    // a change pushed meanwhile (another visitor booking with Carlos) has
    // landed, and once the page's own clock (it ticks every 30 s) has moved a
    // visit that just started from Upcoming to Running late.
    let upcoming: Appointment[] = [];
    await expect(async () => {
      const mine = await call<Appointment[]>(page, `/api/appointments/worker/${me.workerId}`, { token });
      const now = shopNow();
      upcoming = mine.filter((a) => a.status === Status.Scheduled && a.scheduledFor > now);
      const completed = mine.filter((a) => a.status === Status.Completed);
      expect(completed.length, "Carlos has no history").toBeGreaterThan(0);
      await expect(count("Upcoming")).toHaveText(String(upcoming.length), { timeout: 2_000 });
      await expect(count("Completed")).toHaveText(String(completed.length), { timeout: 2_000 });
    }).toPass({ timeout: 45_000 });

    // Every visit on the page is the barber's, and each upcoming one can be started.
    const withWho = frame.getByText(/^with /);
    expect(await withWho.count()).toBeGreaterThan(0);
    await expect(withWho.filter({ hasNotText: `with ${worker.name}` })).toHaveCount(0);
    await expect(section("Upcoming").getByRole("button", { name: "Start" })).toHaveCount(upcoming.length);
  });
});

// ── Client portal ─────────────────────────────────────────────────────────────

test.describe("client portal", { tag: "@demos" }, () => {
  test("the client sees their profile, loyalty progress, and upcoming and past bookings", async ({ page }) => {
    const { frame } = await openDemo(page, "barbershop");
    await signInWithPanel(frame, DEMO_LOGINS.client);
    await expect(frame.getByRole("heading", { level: 1, name: "My Account" })).toBeVisible();

    // What the API gives Jordan himself, with the token the demo holds.
    const token = await sessionToken(page);
    const me = await call<Customer>(page, "/api/customers/me", { token });
    const loyalty = await call<{
      completedVisits: number;
      visitsForReward: number;
      visitsUntilReward: number;
      rewardReady: boolean;
    }>(page, "/api/customers/me/loyalty", { token });

    // Profile.
    const profile = frame.locator(".card").filter({ has: frame.getByRole("heading", { name: "Profile" }) });
    await expect(profile).toContainText(me.name);
    await expect(profile).toContainText(me.email);

    // Loyalty progress.
    expect(loyalty.completedVisits, "Jordan has no completed visit").toBeGreaterThan(0);
    await expect(profile.getByText("Loyalty progress")).toBeVisible();
    await expect(profile).toContainText(
      `${loyalty.completedVisits} completed visit${loyalty.completedVisits === 1 ? "" : "s"}`,
    );
    await expect(profile).toContainText(
      loyalty.rewardReady
        ? "Reward ready!"
        : `${loyalty.visitsUntilReward} more visit${loyalty.visitsUntilReward === 1 ? "" : "s"} until your reward`,
    );
    const percent =
      loyalty.visitsForReward > 0
        ? Math.round(((loyalty.visitsForReward - loyalty.visitsUntilReward) / loyalty.visitsForReward) * 100)
        : 0;
    await expect(profile.locator(".bg-gold-400")).toHaveAttribute("style", new RegExp(`width: ${percent}%`));

    // Upcoming and past bookings, as the API has them. Polled like the
    // barber's page, though this one does not listen for pushes: it shows
    // what it loaded, which is what the API answers a moment later.
    const column = (name: string) =>
      frame.getByRole("heading", { level: 3, name, exact: true }).locator("xpath=..").locator(".card");
    await expect(async () => {
      const mine = await call<Appointment[]>(page, `/api/appointments/customer/${me.id}`, { token });
      const now = shopNow();
      const upcoming = mine.filter(
        (a) => a.status === Status.OnGoing || (a.status === Status.Scheduled && a.scheduledFor > now),
      );
      const past = mine.length - upcoming.length;
      expect(past, "Jordan has no past booking").toBeGreaterThan(0);
      await expect(column("Upcoming & Ongoing")).toHaveCount(upcoming.length, { timeout: 2_000 });
      await expect(column("Past Appointments")).toHaveCount(past, { timeout: 2_000 });
    }).toPass({ timeout: 45_000 });

    await expect(column("Past Appointments").first()).toContainText(/with \S/);
  });
});

// ── Session ───────────────────────────────────────────────────────────────────

test.describe("session", { tag: "@demos" }, () => {
  test("a visitor signed in to the demo is still signed in after the hub page reloads", async ({ page }) => {
    const { frame } = await openDemo(page, "barbershop");
    await signInWithPanel(frame, DEMO_LOGINS.client);
    await expect(frame.getByRole("heading", { level: 1, name: "My Account" })).toBeVisible();

    await page.reload();
    await expect(page.getByTestId("demo-window")).toHaveAttribute("data-state", "ready", { timeout: 30_000 });

    // The demo opens on its landing page again, signed in as before.
    await expect(frame.getByRole("heading", { level: 1, name: "Premium Barbershop" })).toBeVisible();
    await expect(frame.getByRole("banner").getByText(DEMO_LOGINS.client.email, { exact: true })).toBeVisible();
    await expect(frame.getByRole("banner").getByRole("button", { name: "Sign out" })).toBeVisible();
    await expect(demoPanel(frame).getByTestId("demo-signin-Client")).toHaveText("Signed in");

    // And the portal opens without asking to sign in.
    await frame.getByRole("banner").getByRole("link", { name: "My Account" }).click();
    await expect(frame.getByRole("heading", { level: 1, name: "My Account" })).toBeVisible();
    await expect(frame.getByRole("heading", { name: "Profile" })).toBeVisible();
  });
});

// ── Helpers ───────────────────────────────────────────────────────────────────

const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** The row of the admin's users table for exactly this email. */
function userRow(frame: FrameLocator, email: string): Locator {
  return frame.getByRole("row").filter({ has: frame.getByRole("cell", { name: email, exact: true }) });
}

/** The notification the demo shows for an action, while it is on screen. */
function toast(frame: FrameLocator, text: string | RegExp): Locator {
  return frame.locator(".toast").filter({ hasText: text });
}

/** The number a KPI card shows ("$1,234.50" → 1234.5), or NaN while it loads. */
async function amountIn(card: Locator): Promise<number> {
  const text = await card.innerText();
  const match = text.match(/\$?([\d,]+(?:\.\d+)?)\s*$/);
  return match ? Number(match[1]!.replace(/,/g, "")) : Number.NaN;
}

/** Whether anything at all has been drawn on a canvas. */
function painted(canvas: Locator): Promise<boolean> {
  return canvas.evaluate((c: HTMLCanvasElement) => {
    const ctx = c.getContext("2d");
    if (!ctx || c.width === 0 || c.height === 0) return false;
    const { data } = ctx.getImageData(0, 0, c.width, c.height);
    for (let alpha = 3; alpha < data.length; alpha += 4) if (data[alpha] !== 0) return true;
    return false;
  });
}

/**
 * Runs a cleanup step without hiding the test's own failure: an error here is
 * reported as a soft failure (the test is marked failed, its first error kept),
 * so leftover data never goes unnoticed.
 */
async function cleanUp(what: string, step: () => Promise<unknown>): Promise<void> {
  try {
    await step();
  } catch (error) {
    expect.soft(error, `cleanup of ${what} failed — remove it by hand or wait for the demo reset`).toBeUndefined();
  }
}

