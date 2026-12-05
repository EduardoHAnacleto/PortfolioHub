# The hub is a static export: Node only builds it, and the image that runs is
# a small web server holding the files - the same files Cloudflare Pages serves
# in production.

FROM node:22-alpine AS builder
ENV NEXT_TELEMETRY_DISABLED=1
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
# Every NEXT_PUBLIC_ value in .env is baked into the HTML here.
RUN npm run build

# The Caddy release local-prod/ already runs as the edge.
FROM caddy:2.10-alpine
COPY docker/Caddyfile /etc/caddy/Caddyfile
COPY --from=builder /app/out /srv
EXPOSE 3000
