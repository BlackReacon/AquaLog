// Wird via vitest setupFiles ausgeführt – vor allen ESM-Imports der
// Test-Module. Übernimmt DB-Credentials aus der .env (vom test-Skript
// per --env-file geladen) und überschreibt nur Test-spezifische Felder.
import { randomBytes } from 'node:crypto';

// Hard overrides: testspezifisch
process.env.NODE_ENV = 'test';
process.env.LOG_LEVEL = process.env.LOG_LEVEL ?? 'error';
process.env.DB_NAME = 'aqualog_test';
process.env.API_PORT = '0';
process.env.DB_HOST = process.env.TEST_DB_HOST ?? (process.env.DB_HOST === 'db' ? '127.0.0.1' : (process.env.DB_HOST ?? '127.0.0.1'));

// Soft fallbacks: nur falls .env fehlt (z.B. CI ohne .env-Datei)
process.env.DB_USER = process.env.DB_USER ?? 'aqualog';
process.env.DB_PASSWORD = process.env.DB_PASSWORD ?? 'changeme_dev_password';
process.env.JWT_SECRET = process.env.JWT_SECRET ?? randomBytes(48).toString('base64url');
process.env.COOKIE_SECRET = process.env.COOKIE_SECRET ?? randomBytes(48).toString('base64url');
process.env.CORS_ORIGINS = process.env.CORS_ORIGINS ?? 'http://localhost:5173';

// Foto-Storage: pro Test-Run ein temporärer Ordner. Tests, die Fotos
// schreiben, bekommen einen frischen, isolierten Pfad.
import { tmpdir } from 'node:os';
import { mkdtempSync } from 'node:fs';
import { join } from 'node:path';
process.env.PHOTOS_DIR = mkdtempSync(join(tmpdir(), 'aqualog-photos-'));
