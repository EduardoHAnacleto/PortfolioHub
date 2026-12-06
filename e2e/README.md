# End-to-end tests

The portfolio as a visitor meets it. The hub is tested on its own, and each
demo is driven **through the hub's embedded window** — the iframe a recruiter
actually uses — not on its own site. So a passing run means the demo works
*inside the portfolio*: framing allowed, CORS, cookies across subdomains, the
API URLs baked into the static builds, real-time updates, sign-in sessions.

| Spec | What it proves |
|---|---|
| `hub.spec.ts` | The security headers and the 404 page, the header's name and its GitHub, LinkedIn and email links, the degrees and skills in About, the footer's copyright line, the notice that the portfolio projects may not be resold for production, each card's stack-and-details panel on hover or keyboard focus (whole inside the window, beside its card rather than over it, Escape closes it), the two project groups side by side (in production first), live products only linking out, a project in development saying so, each demo live from its own subdomain and allowed to be framed by the hub, read-me and sources, every demo opening in English even for a Portuguese browser |
| `barbershop.spec.ts` | The BarberShop demo end to end (19 tests): public site, anonymous booking, the three demo logins, admin pages and CRUD, real-time updates, the barber and client portals, sessions |
| `pharmacy.spec.ts` | The Pharmacy demo end to end (40 tests): the hero banner, navigation and day/night mode, search and filters, the About & Privacy page, cart and checkout (the WhatsApp hand-off), admin offers with image upload, categories, settings (read only), insights and CSV export, an admin change reaching the storefront on its next load (edge-cached reads, no push), sessions |
| `mobile.spec.ts` | The portfolio on a phone — a Pixel 7 (Chromium, 412 px) and an iPhone 13 mini (WebKit, 375 px): nothing scrolls sideways, the header and cards fit with one card per row, a card's stack and details open in place from a button, the demo window is tall enough to use, and inside it each demo's own phone layout works — BarberShop's menu, booking flow, demo logins panel and admin dashboard; the Pharmacy's offers, floating cart, cart page and menu |

A test marked `test.fail()` describes how the app *should* behave and fails
today because of a known bug, named in its comment; Playwright counts it as
passing while it keeps failing, and flags it as soon as the bug is fixed —
then remove the mark. There are none today: the seven the pharmacy spec had
were fixed in Pharmacy-System#12, and their tests now guard against each one
coming back.

## Run

The suite never starts a server: it runs against a portfolio that is already
up.

- **Locally**, the production-like topology in [`../local-prod`](../local-prod/README.md)
  (the default):

  ```bash
  npx playwright install chromium   # once
  npm run test:e2e
  ```

- **Against the deployed portfolio**, after a release:

  ```bash
  HUB_URL=https://<domain> \
  BARBERSHOP_API_URL=https://barbershop-api.<domain> \
  PHARMACY_API_URL=https://pharmacy-api.<domain> \
  npm run test:e2e
  ```

- **The hub alone**, no demos needed — what CI runs on every pull request,
  against the Docker image, and the deploy runs against the live site:

  ```bash
  HUB_URL=http://localhost:3010 npm run test:e2e:hub
  ```

  Every test that needs the demos is tagged `@demos` (`barbershop.spec.ts` and
  `pharmacy.spec.ts` whole, the embed and language tests in `hub.spec.ts`, the
  demos on a phone in `mobile.spec.ts`); this run leaves them out with
  `--grep-invert @demos`. A new test that opens a demo needs the tag, or CI
  fails on it.

`npm run test:e2e` runs the desktop specs, then the phone checks on each phone,
as three separate Playwright runs (`test:e2e:desktop`, `test:e2e:mobile`). On
Windows, a single run that switches from one phone project's browser to the
other's left the first worker unable to stop, and Playwright waited five
minutes for it after every test had passed.

One spec: `npx playwright test e2e/pharmacy.spec.ts`. Traces and screenshots of
failures land in `test-results/`.

## Rules the specs follow

- **The demos are shared.** Everyone uses the same seeded data and the same
  demo logins. A test creates its own data, named with `unique()`, and removes
  it even when it fails; it never depends on exact seed counts or changes the
  shop's settings or the demo accounts.
- **Sign-ins are rate limited per IP** (the pharmacy: 10 per 5 minutes; the
  barbershop: 30 per minute). Specs sign in once and reuse the page in a serial
  block, and the config runs one worker. Running the whole suite several times
  in a row can still hit the pharmacy's limit: wait out the 5 minutes.
- **API calls go through the demo itself.** `api()` runs `fetch()` inside the
  demo's frame, from its own origin, so the API's CORS policy applies as it
  does for the real site — and it works with `*.localhost`, which Node does not
  resolve on Windows.
