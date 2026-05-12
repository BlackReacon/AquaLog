# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

AquaLog v2 — a privacy-friendly aquarium journal (PWA + API). v1 was LocalStorage-only; v2 adds an API backend with MariaDB and an import path for old v1/v2 LocalStorage backups. README.md is the most detailed reference and is in German.

## Rules
AskUserQuestions
plan first
if you have questions, ask me directly
make a perfect .gitignore

## Workspace layout

pnpm workspace (`pnpm-workspace.yaml`) with three packages:

- `apps/web` — Vite + **vanilla JS** PWA (`@aqualog/web`). No React/Vue/Svelte. Modules are split by domain under `src/core` (router, api client, session, state, theme, sw-register), `src/features` (dashboard, tanks, measurements, charts, photos, reminders, tools, tutorial, data-io), `src/calculators` (volume, heater, hardness, osmose-mix, co2-table, fertilizer, stocking — Vitest-tested), `src/ui` (modal/toast helpers), `src/sw.js` (Workbox service worker, push + notification-click handling).
- `apps/api` — Fastify 4 + Kysely + MariaDB (`@aqualog/api`). Plugins under `src/plugins`, route handlers under `src/routes`, business services under `src/services`, migrations and seeds under `src/db`.
- `packages/shared` — Zod schemas (`auth`, `tank`) and `PROFILES` constants imported by **both** sides. When changing payload shapes, update here so frontend and API stay in sync.

## Common commands

All commands run from the repo root unless noted. The API needs `.env` (copy from `.env.example`); secrets must satisfy minimum lengths in `apps/api/src/config.js` (zod-validated at boot).

```bash
# Install
pnpm install

# Frontend (Vite, port 5173, proxies /api → :3100)
pnpm --filter @aqualog/web dev
pnpm --filter @aqualog/web build
pnpm --filter @aqualog/web test         # vitest run
pnpm --filter @aqualog/web test -- src/calculators/__tests__/calculators.test.js

# API (Fastify on port 3100; node --watch reloads)
DB_HOST=127.0.0.1 pnpm --filter @aqualog/api dev
DB_HOST=127.0.0.1 pnpm --filter @aqualog/api migrate         # also: migrate:down, migrate:status
DB_HOST=127.0.0.1 pnpm --filter @aqualog/api seed            # species data
DB_HOST=127.0.0.1 pnpm --filter @aqualog/api test
DB_HOST=127.0.0.1 pnpm --filter @aqualog/api test -- src/tests/auth.test.js   # single test file

# Quick syntax check (no bundler)
node --check apps/api/src/server.js
node --check apps/web/src/main.js

# Dev infra (MariaDB on 3306, Adminer on 8081)
docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d db adminer
```

`DB_HOST=127.0.0.1` is required for any API command run from the host shell. The default in `.env` is `db` (the Docker service name); without the override, host-side commands cannot resolve the database. Inside containers, `DB_HOST=db` is correct.

## Architecture

### API request lifecycle

`apps/api/src/server.js` registers cross-cutting plugins (sensible, helmet, cors, rate-limit, multipart, error, db, auth, push) and then mounts route modules under `/api/...`. The auth plugin decorates `fastify.authenticate` and exposes JWT verification; protected routes call `fastify.addHook('onRequest', fastify.authenticate)`.

**Auth model:** short-lived JWT access token + rotating refresh token in a signed `HttpOnly` cookie (see `apps/api/src/services/tokens.js`, `routes/auth.js`). Argon2id for password hashes. Frontend never reads the refresh cookie directly — refresh happens via `POST /api/auth/refresh`.

**Ownership check:** every tank-bound resource calls `ensureTankOwner(db, tankId, userId)` from `services/ownership.js` before reading or writing. Don't add new tank-scoped routes without this check.

**Log routes are generated**, not hand-written. `apps/api/src/routes/_log-factory.js` produces the standard `GET/POST nested under /api/tanks/:tankId/<resource>` + `PATCH/DELETE flat under /api/<resource>/:id` pattern for `measurements`, `water-changes`, and `stock-events`. To change list/create/update behavior across all three, edit the factory; to change a single resource's schema or `onAfterInsert`, edit its route file. Measurements pass `checkAlerts` (in `services/alert-manager.js`) as `onAfterInsert` so alert rules fire on insert.

**Photos** are stored on disk (`PHOTOS_DIR`, defaults to `/app/data/photos` inside the container), not in the DB. Upload pipeline: multipart → MIME/size check → Sharp → three variants (`original`, `display`, `thumb`) → metadata row. Variants are streamed via `GET /api/photos/:id/:variant`.

**Push** is optional. Without VAPID keys, reminders and alert rules still persist and fire in the UI; only browser push is silenced. `services/push.js` removes subscriptions that return 404/410. The reminder fan-out runs on a `node-cron` schedule (`REMINDERS_CRON`, default every 5 min); disabled in tests via `REMINDERS_ENABLED=false` / `NODE_ENV=test`.

### Database

MariaDB via Kysely. Migrations are JS files in `apps/api/src/db/migrations/` (numbered `0001_*.js` upward) loaded by an ESM-aware `MigrationProvider` in `db/migrator.js`. Each migration exports `up(db)` and `down(db)`. Seeds live in `db/seeds/` (currently `species.json`).

### Frontend

Bootstrap in `apps/web/src/main.js`: theme → SW register → events → router (`initTabs`) → icon hydration → initial data refresh → background session reattach. The router is hash/tab-based; there is no SPA routing library. Global state lives in `core/state.js`; the API client (`core/api.js`) handles bearer token + automatic refresh on 401.

Vite is configured (`apps/web/vite.config.js`) with `vite-plugin-pwa` in `injectManifest` mode — the service worker source is `src/sw.js`, not generated. Three HTML entry points: `index.html`, `impressum.html`, `datenschutz.html`. Chart.js is shipped as a static asset in `public/assets/` (not bundled) and registered in the runtime cache.

### Tests

- API tests are **integration tests against a real `aqualog_test` DB** (`apps/api/src/tests/setup.js` overrides `DB_NAME` and `PHOTOS_DIR` per run). Vitest is configured `pool: 'forks'`, `singleFork: true` — auth tests share DB state, do not parallelize. The `aqualog_test` database may need to be created and granted manually on first run (see README.md "Tests und Qualitaetssicherung").
- Frontend tests cover `src/calculators/**` only.
- Don't mock the database in API tests — the suite exists to catch real schema/migration drift.

## Conventions to follow

- Comments and user-facing strings are German; code identifiers are English. Match existing tone when editing.
- When adding payload shapes that cross the API boundary, define the Zod schema in `packages/shared/src/schemas/` and import it from both `@aqualog/api` and `@aqualog/web`.
- Tank-scoped endpoints must call `ensureTankOwner` before any DB read/write.
- New log-style resources (timeline-like, tank-bound) should reuse `buildLogRoutes` instead of being hand-rolled.
- Don't store binary content in the DB — extend the Sharp/`PHOTOS_DIR` pipeline instead.
