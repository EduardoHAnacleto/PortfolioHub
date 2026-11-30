import { expect, type Frame, type FrameLocator, type Page } from "@playwright/test";

export type DemoSlug = "barbershop" | "pharmacy";

/** Hosts of each demo's site and API, as the hub's iframes and the sites see them. */
export const demoHosts: Record<DemoSlug, { site: RegExp; api: string }> = {
  barbershop: {
    site: /^https?:\/\/barbershop\./,
    api: process.env.BARBERSHOP_API_URL ?? "http://barbershop-api.portfolio.localhost:8088",
  },
  pharmacy: {
    site: /^https?:\/\/pharmacy\./,
    api: process.env.PHARMACY_API_URL ?? "http://pharmacy-api.portfolio.localhost:8088",
  },
};

/**
 * Opens a project's page in the hub and waits until its demo window is Live.
 *
 * Returns both handles on the embedded demo:
 * - `frame`, a FrameLocator, for interacting with it (locators, clicks, fills);
 * - `context()`, the Frame itself, for reading its URL or running fetch() from
 *   the demo's own origin (see `api`).
 */
export async function openDemo(page: Page, slug: DemoSlug) {
  await page.goto(`/projects/${slug}`);

  const window = page.getByTestId("demo-window");
  await expect(window).toHaveAttribute("data-state", "ready", { timeout: 30_000 });

  const frame: FrameLocator = page.frameLocator('[data-testid="demo-window"] iframe');

  return {
    frame,
    /** The demo's Frame: its current URL, and fetch() from its origin. */
    context: () => demoFrame(page, slug),
  };
}

/** The demo's Frame inside the hub page. Throws if it is not loaded. */
export function demoFrame(page: Page, slug: DemoSlug): Frame {
  const found = page.frames().find((f) => demoHosts[slug].site.test(f.url()));
  if (!found) throw new Error(`The ${slug} demo frame is not on the page (${page.url()})`);
  return found;
}

/**
 * Calls a demo's API from inside its embedded site, as the site itself would.
 *
 * Run from the demo's origin, so the API's CORS policy applies exactly as it
 * does for the real site — and it works wherever the browser can resolve the
 * hosts, including *.localhost, which Node cannot on Windows.
 *
 * Cookies go only with /auth/* calls, as both apps send them: the pharmacy's
 * public reads answer `Access-Control-Allow-Origin: *` so Cloudflare can cache
 * them, and browsers refuse that answer to a request carrying credentials.
 * Pass `credentials` to override.
 */
export async function api<T = unknown>(
  page: Page,
  slug: DemoSlug,
  path: string,
  init: { method?: string; body?: unknown; token?: string; credentials?: RequestCredentials } = {},
): Promise<{ status: number; body: T }> {
  const frame = demoFrame(page, slug);
  const credentials = init.credentials ?? (/\/auth\//.test(path) ? "include" : "omit");
  return frame.evaluate(
    async ({ url, method, body, token, credentials }) => {
      const response = await fetch(url, {
        method,
        credentials,
        headers: {
          ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
      const text = await response.text();
      let parsed: unknown = text;
      try {
        parsed = text ? JSON.parse(text) : null;
      } catch {
        // not JSON — keep the text
      }
      return { status: response.status, body: parsed as never };
    },
    {
      url: `${demoHosts[slug].api}${path}`,
      method: init.method ?? "GET",
      body: init.body,
      token: init.token,
      credentials,
    },
  );
}

/** A name no other run will have, for data a test creates and removes. */
export function unique(prefix: string): string {
  return `${prefix} e2e ${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
}
