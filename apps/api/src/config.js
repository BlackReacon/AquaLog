import { z } from 'zod';

const envSchema = z.object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),

    API_HOST: z.string().default('0.0.0.0'),
    API_PORT: z.coerce.number().int().nonnegative().default(3100),
    API_TRUST_PROXY: z.coerce.boolean().default(false),

    // CORS-erlaubte Origins, kommasepariert. In Dev: Vite-Server.
    CORS_ORIGINS: z.string().default('http://localhost:5173,http://127.0.0.1:5173'),

    // MariaDB
    DB_HOST: z.string().default('db'),
    DB_PORT: z.coerce.number().int().positive().default(3306),
    DB_USER: z.string().default('aqualog'),
    DB_PASSWORD: z.string().min(1, 'DB_PASSWORD ist Pflicht'),
    DB_NAME: z.string().default('aqualog'),
    DB_POOL_MAX: z.coerce.number().int().positive().default(10),

    // Auth – min 32 Zeichen, kein Default in Production
    JWT_SECRET: z.string().min(32, 'JWT_SECRET muss mindestens 32 Zeichen haben'),
    JWT_ACCESS_TTL: z.string().default('15m'),
    JWT_REFRESH_TTL_DAYS: z.coerce.number().int().positive().default(30),
    COOKIE_SECRET: z.string().min(32, 'COOKIE_SECRET muss mindestens 32 Zeichen haben'),
    COOKIE_DOMAIN: z.string().optional(),
    COOKIE_SECURE: z.coerce.boolean().default(false),

    // Foto-Storage – Pfade absolut. Der Container mounted hier ein
    // Volume; lokal per Default ein data/-Ordner.
    PHOTOS_DIR: z.string().default('/app/data/photos'),
    PHOTOS_MAX_BYTES: z.coerce.number().int().positive().default(15 * 1024 * 1024),  // 15 MiB

    // Web-Push (VAPID). Wenn leer → Push-Features sind deaktiviert,
    // aber Reminders/Alerts können trotzdem über die UI verwaltet werden.
    VAPID_PUBLIC_KEY: z.string().default(''),
    VAPID_PRIVATE_KEY: z.string().default(''),
    VAPID_SUBJECT: z.string().default('mailto:noreply@aqualog.local'),

    // Cron-Schedule für den Reminder-Fan-Out (Default: alle 5 Minuten).
    // Im Test-Modus sollte der Cron nicht laufen.
    REMINDERS_CRON: z.string().default('*/5 * * * *'),
    REMINDERS_ENABLED: z.coerce.boolean().default(true)
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
    console.error('[ERROR] Ungültige ENV-Konfiguration:');
    for (const issue of parsed.error.issues) {
        console.error(`  ${issue.path.join('.')}: ${issue.message}`);
    }
    process.exit(1);
}

export const config = parsed.data;
export const corsOrigins = config.CORS_ORIGINS.split(',').map(s => s.trim()).filter(Boolean);
