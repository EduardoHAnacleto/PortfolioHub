/**
 * Everything still to be decided lives in `.env` (template: `.env.example`).
 * This is the only module that reads process.env — components import from here.
 *
 * Every page is statically generated, so these values are read during
 * `next build` and baked into the HTML. Edit `.env`, then rebuild:
 *   docker compose up -d --build
 *
 * Access is static (process.env.NEXT_PUBLIC_X) on purpose: Next can only
 * inline that form, so this module stays safe to import from client code.
 */

/** Unset, empty and whitespace-only all mean "not decided yet". */
function read(value: string | undefined): string | undefined {
  const v = value?.trim();
  return v ? v : undefined;
}

/**
 * Fail the build on a malformed URL instead of shipping a broken link —
 * "linkedin.com/in/me" without a scheme would render as a relative path.
 */
function readUrl(key: string, value: string | undefined): string | undefined {
  const v = read(value);
  if (v === undefined) return undefined;
  try {
    const { protocol } = new URL(v);
    if (protocol === "http:" || protocol === "https:") return v;
  } catch {
    // fall through to the error below
  }
  throw new Error(`${key} in .env must be an absolute http(s) URL — got "${v}"`);
}

export const site = {
  /** Public origin. Resolves relative OpenGraph images into absolute URLs. */
  url:
    readUrl("NEXT_PUBLIC_SITE_URL", process.env.NEXT_PUBLIC_SITE_URL) ?? "http://localhost:3000",
};

export const owner = {
  // Identity: shown as visible placeholders until decided, so gaps are obvious.
  name: read(process.env.NEXT_PUBLIC_OWNER_NAME) ?? "Your Name",
  role: read(process.env.NEXT_PUBLIC_OWNER_ROLE) ?? "Full Stack Developer",
  bio:
    read(process.env.NEXT_PUBLIC_OWNER_BIO) ??
    "Placeholder bio. Passionate developer with experience building full-stack applications from the ground up. Background in backend development with .NET and frontend with Vue.js and React. Comfortable with Docker, CI/CD pipelines, and cloud infrastructure. Currently based in [Location], open to opportunities in Australia and New Zealand.",
  /** Path under public/ (e.g. /me.jpg). Unset shows the generic avatar. */
  photo: read(process.env.NEXT_PUBLIC_OWNER_PHOTO),

  // Links: hidden until decided, rather than pointing at a placeholder.
  githubUrl: readUrl("NEXT_PUBLIC_OWNER_GITHUB_URL", process.env.NEXT_PUBLIC_OWNER_GITHUB_URL),
  linkedinUrl: readUrl(
    "NEXT_PUBLIC_OWNER_LINKEDIN_URL",
    process.env.NEXT_PUBLIC_OWNER_LINKEDIN_URL,
  ),
  email: read(process.env.NEXT_PUBLIC_OWNER_EMAIL),
};

/**
 * Per-project values that depend on where things end up deployed.
 * A live URL left unset hides the demo window instead of showing it offline.
 */
export const projectLinks = {
  barbershop: {
    liveUrl: readUrl("NEXT_PUBLIC_BARBERSHOP_LIVE_URL", process.env.NEXT_PUBLIC_BARBERSHOP_LIVE_URL),
  },
  pharmacy: {
    liveUrl: readUrl("NEXT_PUBLIC_PHARMACY_LIVE_URL", process.env.NEXT_PUBLIC_PHARMACY_LIVE_URL),
    /** The real shop, once it launches. Unset hides the "Production" button. */
    productionUrl: readUrl(
      "NEXT_PUBLIC_PHARMACY_PRODUCTION_URL",
      process.env.NEXT_PUBLIC_PHARMACY_PRODUCTION_URL,
    ),
  },
};
