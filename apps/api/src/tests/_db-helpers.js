// Gemeinsame DB-Reset-Logik für alle Test-Suites. Hält die Liste der
// App-Tabellen an einer Stelle, sodass neue Migrationen nicht zwei
// Test-Files updaten müssen.
import { sql } from 'kysely';
import { readdir } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { Migrator } from 'kysely';

const __dirname = dirname(fileURLToPath(import.meta.url));
const MIGRATIONS_DIR = join(__dirname, '..', 'db', 'migrations');

// Reihenfolge muss FK-respektierend sein, aber wir setzen FK-Checks=0
// trotzdem zur Sicherheit aus.
export const APP_TABLES = [
    'kysely_migration', 'kysely_migration_lock',
    'migration_archive',
    'alert_rules', 'reminders', 'push_subscriptions',
    'photos',
    'tank_species', 'species_compat', 'species',
    'maintenance_events', 'stock_events', 'water_changes', 'measurements',
    'tank_settings', 'tank_ideals', 'tanks',
    'refresh_tokens', 'org_members', 'organizations', 'users'
];

// Tabellen, die zwischen Tests geleert werden (Schema bleibt).
// `species` wird NICHT geleert – die Seed-Daten sollen erhalten bleiben.
export const TRUNCATE_TABLES = [
    'migration_archive',
    'alert_rules', 'reminders', 'push_subscriptions',
    'photos',
    'tank_species',
    'maintenance_events', 'stock_events', 'water_changes', 'measurements',
    'tank_settings', 'tank_ideals', 'tanks',
    'refresh_tokens', 'users'
];

export async function dropAllAppTables(db) {
    await sql`SET FOREIGN_KEY_CHECKS = 0`.execute(db);
    for (const t of APP_TABLES) await sql.raw(`DROP TABLE IF EXISTS ${t}`).execute(db);
    await sql`SET FOREIGN_KEY_CHECKS = 1`.execute(db);
}

export async function truncateData(db) {
    await sql`SET FOREIGN_KEY_CHECKS = 0`.execute(db);
    for (const t of TRUNCATE_TABLES) await sql.raw(`TRUNCATE ${t}`).execute(db);
    await sql`SET FOREIGN_KEY_CHECKS = 1`.execute(db);
}

class EsmFileMigrationProvider {
    async getMigrations() {
        const files = (await readdir(MIGRATIONS_DIR)).filter(f => f.endsWith('.js')).sort();
        const out = {};
        for (const f of files) {
            const url = pathToFileURL(join(MIGRATIONS_DIR, f)).href;
            const mod = await import(url);
            out[f.replace(/\.js$/, '')] = { up: mod.up, down: mod.down };
        }
        return out;
    }
}

export async function migrateToLatest(db) {
    const migrator = new Migrator({ db, provider: new EsmFileMigrationProvider() });
    const result = await migrator.migrateToLatest();
    if (result.error) throw result.error;
    return result;
}
