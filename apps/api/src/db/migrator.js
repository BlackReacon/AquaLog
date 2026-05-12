// CLI-Wrapper für Kysely-Migrationen.
// Nutzung:
//   pnpm --filter @aqualog/api migrate          # bis zur neuesten
//   pnpm --filter @aqualog/api migrate:down     # eine Migration zurück
//   pnpm --filter @aqualog/api migrate:status   # Übersicht
import { readdir } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { Migrator } from 'kysely';
import { getDb, closeDb } from './index.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const MIGRATIONS_DIR = join(__dirname, 'migrations');

class EsmFileMigrationProvider {
    async getMigrations() {
        const files = (await readdir(MIGRATIONS_DIR))
            .filter(f => f.endsWith('.js'))
            .sort();
        const migrations = {};
        for (const file of files) {
            const url = pathToFileURL(join(MIGRATIONS_DIR, file)).href;
            const mod = await import(url);
            const name = file.replace(/\.js$/, '');
            migrations[name] = { up: mod.up, down: mod.down };
        }
        return migrations;
    }
}

async function main() {
    const cmd = process.argv[2] || 'up';
    const db = getDb();
    const migrator = new Migrator({ db, provider: new EsmFileMigrationProvider() });

    let result;
    if (cmd === 'up') {
        result = await migrator.migrateToLatest();
    } else if (cmd === 'down') {
        result = await migrator.migrateDown();
    } else if (cmd === 'status') {
        const all = await migrator.getMigrations();
        for (const m of all) {
            console.log(`${m.executedAt ? '[OK]' : '[ ]'}  ${m.name}${m.executedAt ? ' @ ' + m.executedAt.toISOString() : ''}`);
        }
        await closeDb();
        return;
    } else {
        console.error(`Unbekannter Befehl: ${cmd}. Erlaubt: up, down, status`);
        process.exit(2);
    }

    if (result?.error) {
        console.error('[ERROR] Migration fehlgeschlagen:', result.error);
        await closeDb();
        process.exit(1);
    }
    for (const r of result?.results ?? []) {
        const flag = r.status === 'Success' ? '[OK]' : (r.status === 'Error' ? '[ERROR]' : '[ ]');
        console.log(`${flag}  ${r.direction.toLowerCase().padEnd(4)}  ${r.migrationName}`);
    }
    if (!result?.results?.length) {
        console.log('Nichts zu tun – bereits auf neuestem Stand.');
    }
    await closeDb();
}

main().catch(async err => {
    console.error(err);
    await closeDb();
    process.exit(1);
});
