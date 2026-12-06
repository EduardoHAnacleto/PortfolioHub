# Production-like topology, locally

The hosted portfolio is one domain with flat subdomains: static sites on
Cloudflare and the APIs on one Lightsail instance behind Cloudflare Tunnel (see
`IDEA.md`). This folder runs the same shape on one machine, so the things that
only break on real domains — cookies across subdomains, CORS, `frame-ancestors`,
API URLs baked into static builds — can be checked before deploying.

| Production | Here |
|---|---|
| `https://<domain>` | http://portfolio.localhost:8088 |
| `https://barbershop.<domain>` | http://barbershop.portfolio.localhost:8088 |
| `https://barbershop-api.<domain>` | http://barbershop-api.portfolio.localhost:8088 |
| `https://pharmacy.<domain>` | http://pharmacy.portfolio.localhost:8088 |
| `https://pharmacy-api.<domain>` | http://pharmacy-api.portfolio.localhost:8088 |

Browsers resolve every `*.localhost` name to this machine, so no hosts file is
needed (Python and some other tools on Windows do not; use curl or a browser).
`portfolio.localhost` and its subdomains are one *site*, like `<domain>` and its
subdomains, so the SameSite cookies behave as they will in production. A Caddy
container (`edge`) plays cloudflared: it joins each stack's Docker network and
routes every hostname to a container, as the Tunnel will route them to
`barbershop-api:8080` and `pharmacy-api:80` on the Lightsail instance
(`../deploy/demos`).

## Run it

1. Point each project at these hostnames in its git-ignored `.env`:

   | Repository | `.env` |
   |---|---|
   | BarberShop-Demo | `DEMO_API_BASE=http://barbershop-api.portfolio.localhost:8088`<br>`DEMO_FRAME_ANCESTORS="'self' http://portfolio.localhost:8088 http://localhost:3010"`<br>`DEMO_CORS_ALLOWED_ORIGINS=http://barbershop.portfolio.localhost:8088,http://portfolio.localhost:8088,http://localhost:8180,http://localhost:3010`<br>`DEMO_FRONTEND_URL=http://barbershop.portfolio.localhost:8088` |
   | Pharmacy-System-Demo | `DEMO_API_PUBLIC_URL=http://pharmacy-api.portfolio.localhost:8088`<br>`DEMO_FRAME_ANCESTORS="'self' http://portfolio.localhost:8088 http://localhost:3010"`<br>`DEMO_CORS_ALLOWED_ORIGINS=http://pharmacy.portfolio.localhost:8088,http://localhost:8190` |
   | PortfolioHub | `NEXT_PUBLIC_SITE_URL=http://portfolio.localhost:8088`<br>`NEXT_PUBLIC_BARBERSHOP_LIVE_URL=http://barbershop.portfolio.localhost:8088`<br>`NEXT_PUBLIC_PHARMACY_LIVE_URL=http://pharmacy.portfolio.localhost:8088` |

   The old `localhost:<port>` origins stay in the lists, so the stacks still
   answer on their ports too.

2. Build and start the three stacks — the URLs are baked into the static
   builds, so `--build` is required after changing them:

   ```bash
   docker compose -f docker-compose.demo.yml up -d --build   # in BarberShop-Demo
   docker compose -f docker-compose.demo.yml up -d --build   # in Pharmacy-System-Demo
   docker compose up -d --build                              # in PortfolioHub
   ```

3. Start the edge, from this repository:

   ```bash
   docker compose -f local-prod/docker-compose.yml up -d
   ```

Then open http://portfolio.localhost:8088.

What still differs from production: plain HTTP instead of HTTPS (`*.localhost`
counts as a secure context, so `Secure` cookies work), the `:8088` port, and
the hub served by its Node container rather than as static files.
