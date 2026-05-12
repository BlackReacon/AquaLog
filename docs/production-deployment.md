# Produktions-Deployment – AquaLog v2

Checkliste und Konfigurationsreferenz für den Deutschland-Release.

---

## Pflicht-ENV-Werte in Produktion

```env
NODE_ENV=production
COOKIE_SECURE=true
COOKIE_DOMAIN=.deinedomain.de       # mit führendem Punkt für Subdomain-Sharing
CORS_ORIGINS=https://aqualog.deinedomain.de

# Mindestens 48 Zeichen (base64url empfohlen):
JWT_SECRET=<generieren: node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))">
COOKIE_SECRET=<generieren: wie oben>

# DB – starkes Passwort, kein Default
DB_HOST=db
DB_PASSWORD=<sicheres Passwort>

# VAPID (einmalig generieren, nicht ändern nach erstem Subscriber)
VAPID_PUBLIC_KEY=<pnpm --filter @aqualog/api exec web-push generate-vapid-keys>
VAPID_PRIVATE_KEY=<wie oben>
VAPID_SUBJECT=mailto:kontakt@deinedomain.de
```

---

## Reverse-Proxy (Caddy) – empfohlene Konfiguration

Der Caddy-Server übernimmt TLS, CSP und die statischen Assets.
Fastify/Helmet ist für API-JSON-Responses zuständig (kein HTML → CSP dort nicht nötig).

```caddyfile
aqualog.deinedomain.de {
    # Statische Assets aus dem Vite-Build
    root * /var/www/aqualog/dist
    file_server

    # API-Requests an Fastify weiterleiten
    reverse_proxy /api/* localhost:3100

    # Security Headers für HTML-Seiten
    header {
        Content-Security-Policy "default-src 'self'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' data: blob:; connect-src 'self'; worker-src 'self' blob:; manifest-src 'self'; frame-ancestors 'none';"
        X-Frame-Options "DENY"
        X-Content-Type-Options "nosniff"
        Referrer-Policy "strict-origin-when-cross-origin"
        Permissions-Policy "geolocation=(), microphone=(), camera=()"
        -Server
    }

    encode gzip
}
```

Hinweis: `worker-src 'self' blob:` wird für den Service Worker benötigt.
`img-src data: blob:` wird für die Foto-Lightbox und Thumbnails gebraucht.

---

## Pre-Launch-Checkliste

### Sicherheit
- [ ] Alle Secrets in `.env` generiert (keine Defaults übernommen)
- [ ] `COOKIE_SECURE=true` gesetzt
- [ ] `CORS_ORIGINS` auf Produktionsdomain begrenzt
- [ ] TLS-Zertifikat via Caddy automatisch (Let's Encrypt)
- [ ] CSP via Caddy konfiguriert (siehe oben)
- [ ] `API_TRUST_PROXY=true` falls hinter Caddy/Reverse-Proxy (damit echte Client-IP ins Rate-Limiting einfließt)

### Daten
- [ ] `PHOTOS_DIR` auf persistentes Volume gemountet und beschreibbar
- [ ] Datenbank-Backup eingerichtet (empfohlen: täglich, 30-Tage-Retention)
- [ ] Foto-Storage-Backup eingerichtet (separates Backup von `PHOTOS_DIR`)
- [ ] Restore aus Backup getestet

### Betrieb
- [ ] Healthcheck `GET /api/healthz` im Monitoring hinterlegt
- [ ] Readiness `GET /api/readyz` für Container-Orchestrierung konfiguriert
- [ ] Log-Rotation für Server-Logs (Pino JSON-Output → logrotate oder Aggregator)
- [ ] Log-Retention: max. 30 Tage (Datenschutz-Anforderung)

### Migrationen
- [ ] `pnpm --filter @aqualog/api migrate` vor erstem Start
- [ ] `pnpm --filter @aqualog/api seed` für Spezies-Daten
- [ ] Migrationsstatus vor Updates prüfen: `pnpm --filter @aqualog/api migrate:status`

---

## VAPID-Keys – wichtige Hinweise

VAPID-Keys dürfen nach dem ersten aktiven Push-Subscriber **nicht mehr geändert** werden.
Alle bestehenden Browser-Subscriptions werden mit alten Keys ungültig und müssen neu abonniert werden.

Keys einmalig generieren:
```bash
pnpm --filter @aqualog/api exec web-push generate-vapid-keys
```

Keys sicher aufbewahren (z. B. in einem Secret-Manager).
