# Datenfluss-Inventar – AquaLog v2

Internes Dokument für Datenschutz-Dokumentation (Art. 30 DSGVO: Verzeichnis der Verarbeitungstätigkeiten).
Muss vor Go-Live durch Anwalt/Datenschutzberatung geprüft werden.

Stand: 2026-05-07

---

## Datenfluss-Übersicht

| Datenkategorie | Speicherort | Rechtsgrundlage | Löschfrist | Löschmechanismus |
|---|---|---|---|---|
| E-Mail, Anzeigename, Passwort-Hash | DB: `users` | Art. 6 I b | Bei Kontolöschung | `DELETE /api/me` → CASCADE |
| Refresh-Token (Hash) | DB: `refresh_tokens` | Art. 6 I b | 30 Tage oder Logout | CASCADE auf `users`; Ablauf; Logout-Revoke |
| Aquariumdaten (Tanks, Messwerte, etc.) | DB: `tanks`, `measurements`, `water_changes`, `stock_events`, `tank_ideals`, `tank_settings` | Art. 6 I b | Bei Kontolöschung | CASCADE auf `users` |
| Foto-Metadaten | DB: `photos` | Art. 6 I b | Bei Kontolöschung | CASCADE auf `tanks` → `users` |
| Foto-Dateien (3 Varianten) | Dateisystem: `PHOTOS_DIR/<userId>/<assetId>/` | Art. 6 I b | Bei Kontolöschung | `rm -rf PHOTOS_DIR/<userId>/` nach DB-DELETE |
| Erinnerungen | DB: `reminders` | Art. 6 I b | Bei Kontolöschung | CASCADE auf `users` |
| Alert-Regeln | DB: `alert_rules` | Art. 6 I b | Bei Kontolöschung | CASCADE auf `tanks` |
| Push-Endpoint + Geräteschlüssel | DB: `push_subscriptions` | Art. 6 I a (Einwilligung) | Bei Abmeldung / HTTP 404/410 vom Push-Dienst | CASCADE auf `users`; automatisches Cleanup bei ungültigen Endpoints |
| Access-Token (JWT) | Browser: `sessionStorage` | Art. 6 I b | 15 Minuten (Ablauf) / Tab schließen | Clientseitig; kein Server-State |
| Refresh-Token (Cookie) | Browser: HttpOnly-Cookie `aqualog_rt` | Art. 6 I b | 30 Tage (maxAge); Logout | `clearCookie` bei Logout/Account-Löschung |
| Import-Backup (v1/v2 LocalStorage) | DB: `migration_archive` | Art. 6 I b | Bei Kontolöschung | CASCADE auf `users` |
| Server-Protokolldateien | Dateisystem des Servers | Art. 6 I f | Konfigurationsabhängig (empfohlen: 7–30 Tage) | Log-Rotation des Betreibers |
| Datenbank-Backups | Backup-Storage des Betreibers | Art. 6 I f | Konfigurationsabhängig (empfohlen: 30–90 Tage) | Backup-Retention des Betreibers |

---

## Cookies und Browser-Storage

| Name | Typ | Inhalt | Laufzeit | Flags |
|---|---|---|---|---|
| `aqualog_rt` | HttpOnly-Cookie | Signierter Refresh-Token | 30 Tage | HttpOnly, Signed, Secure (Prod), SameSite=Lax, Path=/api/auth |
| Access-Token | `sessionStorage` | JWT (15 min TTL) | Bis Tab geschlossen | Clientseitig, kein Persist über Tabs |

Keine Third-Party-Cookies, kein Tracking, kein Fingerprinting.

---

## Drittanbieter und Datenübermittlung

Keine. Alle Assets (Schriften, Skripte, Icons) werden lokal mit der Anwendung ausgeliefert.
Hosting in Deutschland; keine Übermittlung in Drittländer.

---

## Betroffenenrechte – technische Umsetzung

| Recht | Endpoint / Mechanismus |
|---|---|
| Auskunft | `GET /api/me/export` → vollständiger JSON-Dump |
| Datenübertragbarkeit | `GET /api/me/export` → JSON |
| Löschung | `DELETE /api/me` → löscht DB-Eintrag (CASCADE), Cookie und Foto-Dateien |
| Berichtigung | App-Einstellungen (Profil bearbeiten), PATCH-Endpoints pro Ressource |
| Einwilligung widerrufen (Push) | App-Einstellungen → Push deaktivieren / Browser-Einstellungen |

---

## Offene Punkte vor Go-Live

- [ ] Log-Retention (Tage) konkret festlegen und in Betriebsdokumentation aufnehmen
- [ ] Backup-Retention konkret festlegen
- [ ] Auftragsverarbeitungsvertrag (AVV) mit Hosting-Anbieter prüfen / abschließen
- [ ] Finale Prüfung durch Anwalt/Datenschutzberatung
