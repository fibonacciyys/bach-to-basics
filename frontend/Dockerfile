# Bach to Basics: frontend image
# Multi-stage build: pnpm build, static files served by nginx with /api proxy

# ── Stage 1: build ──────────────────────────────────────────────────────────
# Node 24 = active LTS (matches CI). Node 20 reached end-of-life in April 2026.
FROM node:24-alpine AS builder

# Corepack installs the exact pnpm version pinned in package.json's
# "packageManager" field (never "latest", which could break the lockfile).
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable

# Self-hosted piano samples (see engine/AudioEngine.ts): when this build arg
# is non-empty, all smplr sample fetches point at this base URL instead of
# the github.io CDN (unreachable from some networks). The placeholder in
# index.html is substituted after the build.
ARG SAMPLES_BASE_URL=""

WORKDIR /app

# Workspace lockfile + manifests at the repo root drive deterministic installs.
# Build context is the repo root (see docker-compose.yml).
COPY pnpm-workspace.yaml package.json pnpm-lock.yaml ./
COPY shared ./shared
COPY frontend ./frontend

RUN pnpm install --frozen-lockfile --filter ./frontend...
RUN pnpm --filter frontend build

# Substitute the sample mirror URL into the built index.html. Two steps so
# the assignment TARGET (window.__SAMPLES_BASE_URL__) is never touched: first
# mark the quoted placeholder VALUE, then replace only the marked token.
# Matches the actual line `window.__SAMPLES_BASE_URL__ = "..."` (note the
# spaces around "="). An empty arg still replaces (-> empty string) so the
# literal placeholder never survives into the page.
RUN sed -i 's|"__SAMPLES_BASE_URL__"|"__SAMPLES_MARK__"|' frontend/dist/index.html \
 && sed -i "s|__SAMPLES_MARK__|${SAMPLES_BASE_URL}|g" frontend/dist/index.html

# ── Stage 2: serve ──────────────────────────────────────────────────────────
# nginx stable branch (1.27 stopped receiving image updates in April 2025).
FROM nginx:1.30-alpine

COPY --from=builder /app/frontend/dist /usr/share/nginx/html
COPY frontend/nginx.conf /etc/nginx/conf.d/default.conf

# Optional self-hosted sample mirror: deployments mount a host directory with
# a mirror of the upstream sample layout at /usr/share/nginx/html/samples (see
# docker-compose.yml frontend volumes). Nothing is baked into the image.
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
