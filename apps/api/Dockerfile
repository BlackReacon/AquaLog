FROM node:20-bookworm-slim AS base
ENV NODE_ENV=production
RUN corepack enable && corepack prepare pnpm@10.33.2 --activate
WORKDIR /app

# ── Build-Stage: Workspace-Dependencies installieren ──
FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json ./apps/api/
COPY packages/shared/package.json ./packages/shared/
RUN pnpm install --frozen-lockfile --filter "@aqualog/api..."

# ── Runtime-Stage ──
FROM base AS runtime
RUN apt-get update && apt-get install -y --no-install-recommends \
        wget \
    && rm -rf /var/lib/apt/lists/*

COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/apps/api/node_modules ./apps/api/node_modules
COPY --from=deps /app/packages/shared/node_modules ./packages/shared/node_modules

COPY package.json pnpm-workspace.yaml ./
COPY apps/api ./apps/api
COPY packages/shared ./packages/shared

WORKDIR /app/apps/api
EXPOSE 3100

# Non-root user
RUN useradd -r -u 10001 -m -s /bin/false aqualog && chown -R aqualog:aqualog /app
USER aqualog

HEALTHCHECK --interval=15s --timeout=3s --start-period=20s --retries=5 \
  CMD wget --quiet --spider "http://127.0.0.1:${API_PORT:-3100}/api/healthz" || exit 1

CMD ["node", "src/server.js"]
