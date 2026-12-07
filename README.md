# PortfolioHub

[![CI](https://github.com/EduardoHAnacleto/PortfolioHub/actions/workflows/ci.yml/badge.svg)](https://github.com/EduardoHAnacleto/PortfolioHub/actions/workflows/ci.yml)
[![Release](https://github.com/EduardoHAnacleto/PortfolioHub/actions/workflows/release.yml/badge.svg)](https://github.com/EduardoHAnacleto/PortfolioHub/actions/workflows/release.yml)

A portfolio hub where a recruiter can read about each project **and try it
live**, with no cloning and no setup. Every project gets a page with a written
overview, screenshots and, where a demo exists, the running app embedded in the
page.

**Live: [eduardohaporthub.com](https://eduardohaporthub.com)**

![The hub's home page](public/media/portfoliohub/hero.png)

---

## What is on it

**Development & portfolio**: a page per project, with the demo embedded.

| Project | Stack | Demo | Code |
|---|---|---|---|
| [BarberShop](https://eduardohaporthub.com/projects/barbershop) | Nuxt + ASP.NET Core 10, Redis | Live: booking, admin dashboard, barber and client portals | [BarberShop-Demo](https://github.com/EduardoHAnacleto/BarberShop-Demo) |
| [Pharmacy Storefront](https://eduardohaporthub.com/projects/pharmacy) | Vue 3 + TypeScript, ASP.NET Core 9 | Live: storefront, cart, WhatsApp checkout, admin | [Pharmacy-System-Demo](https://github.com/EduardoHAnacleto/Pharmacy-System-Demo) |
| [PortfolioHub](https://eduardohaporthub.com/projects/portfoliohub) | Next.js, Cloudflare | This site | this repository |
| [HospitalityApp](https://eduardohaporthub.com/projects/hospitalityapp) | .NET modular monolith, Nuxt, Expo | In development | private |

**In production**: real products the hub only links to, as nobody should
change a real business's data from a portfolio.

| Product | Link |
|---|---|
| Kulumi | [kulumi.app](https://kulumi.app) |
| FarmaVilmo, the Pharmacy Storefront at a real shop | [farmavilmo.com](https://www.farmavilmo.com) |

The demos are sandboxes with fictional data: EF Core InMemory, seeded on start,
reset every 6 hours, with shared demo logins shown on each site.

## How it is hosted

```
eduardohaporthub.com             Cloudflare Pages     the hub: this repository, static files
barbershop.eduardohaporthub.com  Cloudflare Workers   BarberShop front, static files
pharmacy.eduardohaporthub.com    Cloudflare Workers   Pharmacy front, static files
barbershop-api.…                 Cloudflare Tunnel →  AWS Lightsail: BarberShop API + Redis
pharmacy-api.…                   Cloudflare Tunnel →  AWS Lightsail: Pharmacy API
```

- Only the two APIs need a running process. They share one small Lightsail
  instance with no HTTP port open: `cloudflared` connects out to Cloudflare and
  brings the requests in.
- Everything sits under one domain on purpose. The demos keep their sessions
  in cookies, and inside the hub's iframe those only travel between hub, front
  and API when all three are the same *site*. Subdomains of one domain are;
  separate `*.pages.dev` or `*.workers.dev` hosts would not be, and the
  browser would block the cookies as third-party.
- Each demo allows the hub, and only the hub, to frame it
  (`Content-Security-Policy: frame-ancestors`). The hub itself may not be
  framed by anyone.

The step-by-step deployment guide, in Portuguese, is in
[`deploy/README.md`](deploy/README.md).

## How it is built

- **Next.js 15** (App Router), **React 19**, **TypeScript**, **Tailwind CSS**.
- A static export (`output: "export"`): every page is generated at build time,
  so production has no server. Headers Next can no longer send live in
  [`public/_headers`](public/_headers), which Cloudflare applies.
- Before a demo is embedded, the hub checks that it answers. A demo that is down
  shows "Demo unavailable" with a retry button, never the browser's error page.
- Personal details and demo addresses come from environment variables, baked
  into the HTML at build time (see [Configuration](#configuration)). Project
  content lives in [`src/data/projects.ts`](src/data/projects.ts).

```
src/
  app/               pages (home, /projects/[slug], 404, error), layout, icon
  components/        Hero, About, project cards, the demo window, read-me, gallery
  config/site.ts     the one place that reads the environment
  data/projects.ts   each project's content
public/media/<slug>/ screenshots, GIFs and videos
e2e/                 Playwright end-to-end tests
deploy/              hosting guide and the demo APIs' server setup
local-prod/          the production topology on one machine
```

## Running it locally

Requires Docker.

```bash
cp .env.example .env      # and fill it in; every key is documented there
docker compose up -d --build
# http://localhost:3010
```

The image is the static export behind Caddy, which serves it the way
Cloudflare does: clean URLs, the 404 page and the same headers. After editing
`.env`, rebuild: the values are baked into the HTML, so a restart is not
enough.

To see the demos inside the hub, start each one from its own repository
(`docker compose -f docker-compose.demo.yml up -d --build`). Both already allow
the local hub to frame them. [`local-prod/`](local-prod/README.md) runs the
whole portfolio the way it is hosted, on subdomains of `portfolio.localhost`,
to test what only breaks with real domains: cookies across subdomains, CORS,
framing, and the API addresses baked into the static builds.

## Configuration

[`.env.example`](.env.example) documents every key. Everything in it ends up in
public HTML, so it never holds a secret.

| Keys | What they do |
|---|---|
| `NEXT_PUBLIC_SITE_URL` | The public origin, so shared links get a preview image |
| `NEXT_PUBLIC_OWNER_NAME`, `_ROLE`, `_BIO`, `_PHOTO` | Who the portfolio is for. An unset name, role or bio shows a visible placeholder; no photo shows a generic avatar |
| `NEXT_PUBLIC_OWNER_GITHUB_URL`, `_LINKEDIN_URL`, `_EMAIL` | The header's contact links. Unset ones are hidden; a malformed URL fails the build |
| `NEXT_PUBLIC_BARBERSHOP_LIVE_URL`, `NEXT_PUBLIC_PHARMACY_LIVE_URL` | Each demo's address. Unset hides the demo window |

## Tests

End-to-end tests in Playwright drive the hub the way a visitor does: on a
desktop, on a Pixel 7 and on an iPhone 13 mini. The demo tests go into each
demo **through the hub's embedded window**, so they also cover framing, CORS,
cookies across subdomains and the API addresses of the builds.

```bash
npm ci
npx playwright install chromium webkit

# The hub alone, against the Docker image above
HUB_URL=http://localhost:3010 npm run test:e2e:hub

# Everything, demos included, against the live site
HUB_URL=https://eduardohaporthub.com \
BARBERSHOP_API_URL=https://barbershop-api.eduardohaporthub.com \
PHARMACY_API_URL=https://pharmacy-api.eduardohaporthub.com \
npm run test:e2e
```

[`e2e/README.md`](e2e/README.md) covers what each spec checks, and the rules
for sharing the demos' data and their sign-in rate limits.

## CI/CD

GitHub Actions, every action pinned to a commit SHA.

| Workflow | When | What it does |
|---|---|---|
| [`ci.yml`](.github/workflows/ci.yml) | Every pull request | Lint, types, the static export, then the hub's end-to-end tests on a desktop and two phones, against the Docker image |
| [`release.yml`](.github/workflows/release.yml) | Every push to `main` | CI, then the deploy below |
| [`deploy.yml`](.github/workflows/deploy.yml) | Called by the release, or by hand | Builds with the repository's variables, publishes to Cloudflare Pages, checks the site answers, and runs the hub's tests against it. Run by hand with an earlier commit of `main`, it rolls back to it |
| [`e2e-production.yml`](.github/workflows/e2e-production.yml) | By hand | The whole suite, demos included, against production. Kept out of the release because it writes to the demos' data |

The demos are released from their own repositories: on every push to a demo's
`main`, Cloudflare Workers Builds rebuilds its front, and a new API image is
published to GHCR, which the server pulls when it is told to.
