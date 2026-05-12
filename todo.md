# AquaLog – Release-Planung

Ziel: Erster Release im deutschsprachigen Raum. Serverstandort Deutschland, keine externen CDN/Drittressourcen.
Rechtliche Texte koennen technisch vorbereitet werden, brauchen vor Go-Live aber anwaltliche Abnahme.

---

## Offene Punkte nach Prioritaet

### P0 — Muss vor Release (Blocker)

**Recht & Datenschutz**
- [x] Datenfluss-Inventar erstellt: `docs/data-flow-inventory.md` — alle Datenkategorien, Speicherorte, Rechtsgrundlagen, Loeschfristen
- [x] DSGVO-Inhalte in Datenschutzerklaerung aufgenommen: Verantwortlicher, alle Datenarten, Rechtsgrundlagen, Speicherdauer, Betroffenenrechte, Beschwerderecht, Hinweis auf Anwalts-Abnahme
- [x] Loeschung/Export gefixt: `apps/api/src/routes/me.js` — Export ergaenzt um Photos, Reminders, AlertRules, PushSubs; Loeschung raeumt jetzt Foto-Dateien auf Disk auf (`PHOTOS_DIR/<userId>/`)

**Produktionssicherheit**
- [x] Cookie- und Auth-Production-Config: Code korrekt (`COOKIE_SECURE` aus ENV, `httpOnly`, `sameSite: lax`, `signed`); ENV-Checkliste in `docs/production-deployment.md`
- [x] CORS einschraenken: via `CORS_ORIGINS` ENV — `docs/production-deployment.md` dokumentiert
- [x] Security Headers/CSP: Helmet korrekt (API = JSON, kein HTML); CSP-Konfiguration via Caddy in `docs/production-deployment.md` dokumentiert

### P1 — Sollte vor Release fertig sein

**QA – Manuelle Tests**
- [x] Smoke-Tests: Registrierung, Login, Logout, Token-Refresh, Becken CRUD, Messungen CRUD, Wasserwechsel, Besatz, Foto Upload/Delete/Lightbox, Reminder, Push-Aktivierung, Export, Account-Loeschung
- [x] Fehlerfaelle: API offline (TypeError → generischer Toast), 404 (ApiError), abgelaufene Tokens (auto-refresh), fehlende Push-Berechtigung (klare Fehlermeldung), zu grosse Fotos (400), ungueltige Eingaben (Zod 400)
- [x] Offline/PWA: `devOptions: enabled: false` korrekt; Production-Build erzeugt SW mit 12 gecachten Entries, Manifest und Icons vorhanden, keine externen Requests

**Legal**
- [ ] Rechtliche Abnahme einplanen: Impressum und Datenschutzerklaerung vor Go-Live durch Anwalt/Datenschutzberatung fuer Deutschland/DACH pruefen lassen

### P2 — Kann kurz nach Launch nachgezogen werden

- [ ] Browser/Device-Matrix: Chrome, Firefox, Safari/iOS, Android Chrome
- [x] Robots/Sitemap finalisiert: `og:image` auf existierenden `icon-512.png` korrigiert (war broken reference), `twitter:card` auf `summary`, `lastmod` in Sitemap ergaenzt
- [x] Betrieb dokumentieren: `docs/production-deployment.md` — Backups, Log-Retention, Healthchecks, Caddy-CSP, Migrationsprozess, VAPID-Hinweise
- [x] API-Tests Sandbox: `DB_HOST=127.0.0.1` in `CLAUDE.md` dokumentiert; 49/49 Tests gruen

---

## Kuenftige Sprints

### Sprint 6: Zuechter-Modul + Vereins-Modus
- [ ] Org-Support in DB
- [ ] Rollen & Rechte

### Sprint 7: Analytics + Export + Polish
- [ ] PDF/CSV Export
- [ ] Messwert-Statistiken

---

## Abgeschlossen

### Release-Blocker (behoben)
- [x] Google Fonts CDN-Import aus `style.css` entfernt; lokale Fonts unter `public/fonts/` genutzt
- [x] Keine externen Ressourcen im Build verifiziert
- [x] Legal-Seiten (`impressum.html`, `datenschutz.html`) technisch korrigiert (Pfade, fehlende `script.js`)
- [x] Sitemap/Footer-Routen vereinheitlicht
- [x] SEO/Meta-Texte aktualisiert (API-Backend, kein LocalStorage-only mehr)
- [x] Impressum auf `§ 5 DDG` aktualisiert
- [x] Datenschutzerklaerung fuer v2-Architektur neu geschrieben

### Barrierefreiheit (WCAG 2.2 AA)
- [x] Tastaturbedienung, sichtbarer Fokus, Fokusreihenfolge, Screenreader-Namen
- [x] Dialoge: Fokusfalle, Escape, Rueckfokus, `aria-modal`
- [x] Tab-Navigation mit `aria-selected`, Fokus und Panel-Zuordnung
- [x] Chart-Canvas mit Textalternative fuer Screenreader
- [x] Formularvalidierung mit `aria-invalid` und programmatischer Fehlerzuordnung
- [x] `prefers-reduced-motion` fuer Animationen

### Verifikationsstand
- [x] Web-Tests: 20 passed
- [x] Web-Build: erfolgreich (PWA, 12 Precache-Entries, keine externen URLs)
- [x] API-Tests (mit DB): 49 passed (inkl. neue me.test.js mit displayName-Assertion)

### Pre-Release QA (Mai 2026)
- [x] Bug: Modal-Backdrop unsichtbar nach erstem Schliessen — CSS animation → transition umgestellt (`requestAnimationFrame`)
- [x] Bug: Reminder wurde mit `tankId: NaN` gespeichert — `renderForm()` holt jetzt Cloud-Tank-ID via API
- [x] Bug: DSGVO-Export lieferte `display_name` statt `displayName` — camelCase-Normalisierung in `me.js` ergaenzt
- [x] `.gitignore` erweitert: `.vite/`, `coverage/`, `*.pem`/`*.key`/`*.cert`, Editor-Tempfiles

### Sprint 7A: UI Polish + QA
- [x] Emoji-UI durch semantisches SVG-Icon-System ersetzt
- [x] Dashboard-Hero ueberarbeitet
- [x] Header bereinigt (`AquaLog`-Marke, kein Caret)
- [x] Select-Felder ans App-Design angepasst
- [x] Foto-Galerie-Leerzustand responsiv
- [x] App-Footer mit Datenschutz-/Impressum-Links
- [x] API-Testsetup: Docker-DB-Host `db` → lokal `127.0.0.1`, `TEST_DB_HOST` als Override

### Sprint 5B: Reminders + Web Push
- [x] Migration `0007_reminders`: `push_subscriptions`, `reminders`, `alert_rules`
- [x] Backend: VAPID-Config, `web-push`, `node-cron`-Scheduler
- [x] API: `/api/push/subscribe`, `/api/reminders` CRUD + `/fire`
- [x] Frontend: Service Worker via `injectManifest`, Push-Client, Reminder-Widget, Reminder-Manager

### Sprint 5C: Alert-Rules + Auto-Push
- [x] Schwellwert-Pruefung (above/below) und Trend-Analyse (`window_n`)
- [x] Cooldown-Logik (6 h) gegen Push-Spam
- [x] `onAfterInsert`-Hook in `_log-factory.js`, automatischer Alert-Check bei Messungen
