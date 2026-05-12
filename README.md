# AquaLog v2

AquaLog ist ein datenschutzfreundliches Aquarium-Tagebuch fuer Suesswasser-Aquarianer, Zuechter und Vereine. Die App kombiniert Multi-Tank-Verwaltung, Wasserwerte, Wasserwechsel, Besatzereignisse, Foto-Tagebuch, Smart Reminders, Push-Benachrichtigungen, Alert-Regeln, Rechner und eine kleine Spezies-Datenbank.

> v2 ist in aktiver Entwicklung. Die letzte stabile v1 war LocalStorage-only; v2 nutzt ein API-Backend mit MariaDB und kann alte LocalStorage-Daten importieren.

## Funktionsumfang

- Benutzerkonten mit Access-Token und HttpOnly-Refresh-Cookie.
- Mehrere Aquarien pro User mit Profilen, Volumen, Massen, Setup-Datum und Notizen.
- Idealwerte pro Tank, automatisch aus Profilen vorbelegt oder manuell gepflegt.
- Messwerte fuer Temperatur, pH, KH, GH, NO2, NO3, NH4 und CO2.
- Wasserwechsel- und Besatz-Logs.
- Dashboard, Diagramme, Monatsstatistiken und Bewertung von Messwerten.
- Foto-Tagebuch mit Upload, Sharp-Verarbeitung, Thumbnail/Display/Original-Varianten, Tags und Zuordnung zu Ereignissen.
- Smart Reminders fuer Wartung, Tests, Filterreinigung, Duengung und eigene Aufgaben.
- Web-Push-Infrastruktur fuer Reminders und Messwert-Alerts.
- Alert-Regeln fuer Schwellenwerte und Trends auf Messwerten.
- Rechner-Suite: Volumen, Heizer, Haerte, Osmose-Mix, CO2-Tabelle, Duenger und Besatz.
- Spezies-Datenbank mit Filterung nach Art, Schwierigkeit und Suchtext.
- Importpfad fuer v1/v2 LocalStorage-Backups.
- PWA-Grundlage mit Service Worker, Manifest, Icons und statischen Datenschutz-/Impressum-Seiten.

## Architektur

```text
apps/
  web/        Vite + Vanilla-JS-PWA
  api/        Fastify + Kysely + MariaDB
packages/
  shared/     Geteilte Zod-Schemas und Profil-Konstanten

docker-compose.yml      API + MariaDB
docker-compose.dev.yml  Dev-Overlay mit lokalem DB-Port und Adminer
```

### Frontend

Das Frontend liegt in `apps/web` und ist bewusst ohne grosses Framework gebaut. Die Module sind nach Domänen getrennt:

- `src/core`: API-Client, Session, Router, globaler State, Theme, Service-Worker-Registrierung.
- `src/features`: Dashboard, Tanks, Measurements, Charts, Photos, Reminders, Tools, Tutorial und Datenimport/export.
- `src/calculators`: fachliche Rechnerlogik mit Vitest-Tests.
- `src/ui`: Modal- und Toast-Helfer.
- `src/sw.js`: Push- und Notification-Click-Handling fuer den Service Worker.

Der Vite-Devserver proxyt `/api` standardmaessig an `http://localhost:3100`, damit Frontend und Backend lokal wie eine App wirken.

### Backend

Das Backend liegt in `apps/api`:

- Fastify fuer HTTP, Auth-Hooks, Rate Limits, CORS und Error-Handling.
- Kysely fuer SQL und Migrationen.
- MariaDB als persistente Datenbank.
- Argon2id fuer Passwort-Hashes.
- JWT Access Tokens plus rotierende Refresh Tokens im signierten HttpOnly-Cookie.
- Sharp fuer Bildvarianten.
- `web-push` und `node-cron` fuer Push-Fan-out und Reminder-Ticks.

### Shared Package

`packages/shared` enthaelt Zod-Schemas und Profilkonstanten, die Frontend und API gemeinsam verwenden. Dadurch bleiben Payload-Formate fuer Auth, Tanks und Logs konsistent.

## Voraussetzungen

- Node.js >= 20
- pnpm >= 9
- Docker Desktop oder kompatible Docker-Engine
- Ein freier lokaler Port fuer:
  - `5173` Frontend
  - `3100` API
  - `3306` MariaDB im Dev-Overlay
  - `8081` Adminer

## Lokales Setup

### 1. Dependencies installieren

```bash
pnpm install
```

### 2. `.env` anlegen

```bash
cp .env.example .env
```

Danach mindestens diese Secrets ersetzen:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

Generiere jeweils eigene Werte fuer:

- `JWT_SECRET`
- `COOKIE_SECRET`
- `DB_PASSWORD`
- optional `DB_ROOT_PASSWORD`

Fuer lokale Entwicklung ausserhalb von Docker sollte `DB_HOST=127.0.0.1` gesetzt sein. Im API-Container wird `DB_HOST=db` verwendet.

### 3. Datenbank und Adminer starten

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d db adminer
```

Danach sind erreichbar:

- MariaDB: `127.0.0.1:3306`
- Adminer: http://localhost:8081

Adminer-Daten im Dev-Setup:

- Server: `db`
- Benutzer: Wert aus `DB_USER`
- Passwort: Wert aus `DB_PASSWORD`
- Datenbank: Wert aus `DB_NAME`

### 4. Migrationen ausfuehren

```bash
DB_HOST=127.0.0.1 pnpm --filter @aqualog/api migrate
```

Migrationen liegen in `apps/api/src/db/migrations`. Der Migrator unterstuetzt:

```bash
pnpm --filter @aqualog/api migrate
pnpm --filter @aqualog/api migrate:down
pnpm --filter @aqualog/api migrate:status
```

### 5. Spezies-Daten seed-en

```bash
DB_HOST=127.0.0.1 pnpm --filter @aqualog/api seed
```

Die Seed-Daten liegen in `apps/api/src/db/seeds/species.json`.

### 6. Backend starten

```bash
DB_HOST=127.0.0.1 pnpm --filter @aqualog/api dev
```

Healthchecks:

- http://localhost:3100/api/healthz
- http://localhost:3100/api/readyz

### 7. Frontend starten

```bash
pnpm --filter @aqualog/web dev
```

Frontend:

- http://localhost:5173

## Alternative: API als Container

Der Basis-Stack kann DB und API zusammen starten:

```bash
docker compose --env-file .env up -d api
```

In der aktiven Entwicklung ist die lokale API per `pnpm --filter @aqualog/api dev` oft praktischer, weil sie Watch-Reload nutzt und direkt den Worktree-Code ausfuehrt.

## Web Push

Push ist optional. Ohne VAPID-Keys werden Reminders gespeichert und in der App angezeigt, aber es werden keine Browser-Push-Nachrichten versendet.

VAPID-Keys erzeugen:

```bash
pnpm --filter @aqualog/api exec web-push generate-vapid-keys
```

Dann in `.env` setzen:

```env
VAPID_PUBLIC_KEY=...
VAPID_PRIVATE_KEY=...
VAPID_SUBJECT=mailto:noreply@aqualog.local
```

Backend neu starten. Das Frontend fragt `GET /api/push/vapid-public-key` ab und zeigt die Aktivierung nur sinnvoll an, wenn Push serverseitig verfuegbar ist. Subscriptions werden in `push_subscriptions` gespeichert. Tote Subscriptions mit HTTP 404/410 werden beim Versand automatisch entfernt.

## Foto-Storage

Fotos werden nicht in der Datenbank gespeichert. Die DB enthaelt Metadaten und Pfade; Dateien liegen unter `PHOTOS_DIR`.

Die Upload-Pipeline:

1. Multipart-Upload an `POST /api/photos`.
2. MIME- und Groessenpruefung.
3. Verarbeitung mit Sharp.
4. Speicherung als Original-, Display- und Thumbnail-Variante.
5. Metadaten in der Tabelle `photos`.

Im Docker-Setup wird `./data/photos` nach `/app/data/photos` gemountet. Lokal sollte `PHOTOS_DIR` auf einen absoluten Pfad zeigen.

## Datenmodell

Die wichtigsten Tabellen:

- `users`, `refresh_tokens`
- `organizations`, `organization_members`
- `tanks`, `tank_ideals`, `tank_settings`
- `measurements`, `water_changes`, `stock_events`
- `migration_archive`
- `species`
- `photos`
- `push_subscriptions`, `reminders`, `alert_rules`

Alle tankgebundenen Ressourcen pruefen serverseitig Ownership. Archivierte Tanks werden fuer die meisten Zugriffe ausgeblendet.

## API-Uebersicht

### System

| Methode | Pfad | Beschreibung |
|---|---|---|
| GET | `/api/healthz` | Liveness-Check |
| GET | `/api/readyz` | DB-Readiness-Check |

### Auth

| Methode | Pfad | Beschreibung |
|---|---|---|
| POST | `/api/auth/register` | User anlegen, Access Token und Refresh-Cookie ausgeben |
| POST | `/api/auth/login` | Login |
| POST | `/api/auth/refresh` | Refresh Token rotieren und neues Access Token ausgeben |
| POST | `/api/auth/logout` | Refresh Token widerrufen |
| GET | `/api/auth/me` | Aktuellen User laden |

### Tanks

| Methode | Pfad | Beschreibung |
|---|---|---|
| GET | `/api/tanks` | Eigene Tanks listen |
| POST | `/api/tanks` | Tank anlegen |
| GET | `/api/tanks/:id` | Tank-Details |
| PATCH | `/api/tanks/:id` | Tank aktualisieren |
| DELETE | `/api/tanks/:id` | Tank archivieren |
| GET | `/api/tanks/:id/ideals` | Idealwerte laden |
| PUT | `/api/tanks/:id/ideals` | Idealwerte ersetzen |
| GET | `/api/tanks/:id/settings` | Tank-Einstellungen laden |
| PUT | `/api/tanks/:id/settings` | Tank-Einstellungen speichern |

### Logs

Messwerte:

| Methode | Pfad | Beschreibung |
|---|---|---|
| GET | `/api/tanks/:tankId/measurements` | Messwerte listen |
| POST | `/api/tanks/:tankId/measurements` | Messwert anlegen und Alerts pruefen |
| PATCH | `/api/measurements/:id` | Messwert aktualisieren |
| DELETE | `/api/measurements/:id` | Messwert loeschen |

Wasserwechsel:

| Methode | Pfad | Beschreibung |
|---|---|---|
| GET | `/api/tanks/:tankId/water-changes` | Wasserwechsel listen |
| POST | `/api/tanks/:tankId/water-changes` | Wasserwechsel anlegen |
| PATCH | `/api/water-changes/:id` | Wasserwechsel aktualisieren |
| DELETE | `/api/water-changes/:id` | Wasserwechsel loeschen |

Besatz:

| Methode | Pfad | Beschreibung |
|---|---|---|
| GET | `/api/tanks/:tankId/stock-events` | Besatzereignisse listen |
| POST | `/api/tanks/:tankId/stock-events` | Besatzereignis anlegen |
| PATCH | `/api/stock-events/:id` | Besatzereignis aktualisieren |
| DELETE | `/api/stock-events/:id` | Besatzereignis loeschen |

### Fotos

| Methode | Pfad | Beschreibung |
|---|---|---|
| GET | `/api/tanks/:tankId/photos` | Fotos eines Tanks listen |
| POST | `/api/photos` | Foto hochladen |
| GET | `/api/photos/:id` | Foto-Metadaten laden |
| GET | `/api/photos/:id/:variant` | Datei fuer `thumb`, `display` oder `original` streamen |
| PATCH | `/api/photos/:id` | Caption, Tags oder Zuordnung aktualisieren |
| DELETE | `/api/photos/:id` | Foto und Dateien loeschen |

### Reminders und Push

| Methode | Pfad | Beschreibung |
|---|---|---|
| GET | `/api/reminders` | Reminders listen |
| POST | `/api/reminders` | Reminder anlegen |
| PATCH | `/api/reminders/:id` | Reminder aktualisieren |
| DELETE | `/api/reminders/:id` | Reminder loeschen |
| POST | `/api/reminders/:id/fire` | Reminder manuell als Push testen |
| GET | `/api/push/vapid-public-key` | Public Key und Push-Status laden |
| POST | `/api/push/subscribe` | Browser-Subscription speichern |
| DELETE | `/api/push/subscribe` | Subscription loeschen |
| POST | `/api/push/test` | Test-Push senden |

### Spezies und Migration

| Methode | Pfad | Beschreibung |
|---|---|---|
| GET | `/api/species` | Spezies suchen und filtern |
| GET | `/api/species/:id` | Spezies-Details |
| POST | `/api/migration/import` | v1/v2 LocalStorage-Backup importieren |

## Alert-Regeln

Alert-Regeln liegen in `alert_rules`. Aktuell werden sie beim Anlegen neuer Messwerte ueber `checkAlerts` ausgewertet.

Unterstuetzte Bedingungen:

- `above`: Wert liegt ueber `threshold`.
- `below`: Wert liegt unter `threshold`.
- `trend_up`: letzte `window_n` Werte steigen monoton.
- `trend_down`: letzte `window_n` Werte fallen monoton.

Ein Cooldown verhindert Push-Spam. `last_triggered_at` wird nur aktualisiert, wenn mindestens ein Push erfolgreich versendet wurde.

## Tests und Qualitaetssicherung

Frontend-Rechner:

```bash
pnpm --filter @aqualog/web test
```

API-Tests:

```bash
DB_HOST=127.0.0.1 pnpm --filter @aqualog/api test
```

Falls die Testdatenbank noch nicht existiert:

```bash
docker exec -i aqualog-db mariadb -u root -p"$(grep ^DB_ROOT_PASSWORD .env | cut -d= -f2)" \
  -e "CREATE DATABASE IF NOT EXISTS aqualog_test;
      GRANT ALL PRIVILEGES ON aqualog_test.* TO '$(grep ^DB_USER .env | cut -d= -f2)'@'%';
      FLUSH PRIVILEGES;"
```

Web-Build:

```bash
pnpm --filter @aqualog/web build
```

Schnelle Syntaxchecks fuer einzelne Dateien:

```bash
node --check apps/api/src/server.js
node --check apps/web/src/main.js
```

## Nuetzliche Befehle

```bash
# Alle Dependencies
pnpm install

# Frontend
pnpm --filter @aqualog/web dev
pnpm --filter @aqualog/web build
pnpm --filter @aqualog/web test

# API
DB_HOST=127.0.0.1 pnpm --filter @aqualog/api dev
DB_HOST=127.0.0.1 pnpm --filter @aqualog/api migrate
DB_HOST=127.0.0.1 pnpm --filter @aqualog/api seed
DB_HOST=127.0.0.1 pnpm --filter @aqualog/api test

# Docker
docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d db adminer
docker compose -f docker-compose.yml -f docker-compose.dev.yml ps
docker compose -f docker-compose.yml -f docker-compose.dev.yml logs -f db
docker compose -f docker-compose.yml -f docker-compose.dev.yml down
```

## Troubleshooting

### `Access denied for user 'aqualog'`

Das MariaDB-Volume wurde wahrscheinlich mit anderen Credentials initialisiert als die aktuelle `.env`. Entweder die passenden alten Werte verwenden oder das Dev-Volume bewusst neu anlegen.

### `connect EPERM 127.0.0.1:3306`

Das passiert in sandboxed Umgebungen, wenn lokale Netzwerkzugriffe nicht erlaubt sind. Befehl mit entsprechender Freigabe erneut ausfuehren.

### Push-Banner erscheint, aber Aktivierung scheitert

Pruefen:

- Backend neu gestartet nach Setzen der VAPID-Keys?
- `GET /api/push/vapid-public-key` liefert `enabled: true`?
- Browser erlaubt Benachrichtigungen fuer `localhost:5173`?
- Service Worker ist registriert?

### Fotos werden nicht angezeigt

Pruefen:

- `PHOTOS_DIR` ist absolut und beschreibbar.
- Im Docker-Setup ist `./data/photos` gemountet.
- Die Dateien existieren noch zu den in der DB gespeicherten Pfaden.

### Port bereits belegt

Typische Ports:

- `5173`: Vite
- `3100`: API
- `3306`: MariaDB
- `8081`: Adminer

Laufende Container pruefen:

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml ps
```

## Deployment-Hinweise

- In Production starke, individuelle Secrets verwenden.
- `COOKIE_SECURE=true` hinter HTTPS setzen.
- `CORS_ORIGINS` auf echte Frontend-Origin begrenzen.
- `PHOTOS_DIR` auf persistentes Storage legen und sichern.
- VAPID-Keys einmalig erzeugen und stabil halten, sonst muessen Browser neu subscriben.
- Datenbank-Backups fuer MariaDB und Foto-Storage getrennt einplanen.

## Lizenz

[ISC](LICENSE) - erstellt von Daria Schmidt.
