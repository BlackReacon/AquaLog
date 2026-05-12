// Idempotenter Species-Seed: vorhandene Einträge werden anhand des
// scientific_name aktualisiert (UPSERT), Neue eingefügt. So kann der
// Seed jederzeit erneut laufen, ohne Duplikate zu erzeugen.
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { getDb, closeDb } from '../index.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

async function loadJson(name) {
    const raw = await readFile(join(__dirname, name), 'utf8');
    return JSON.parse(raw);
}

function toRow(s) {
    return {
        kind: s.kind,
        scientific_name: s.scientific_name,
        common_de: s.common_de ?? null,
        common_en: s.common_en ?? null,
        min_tank_l: s.min_tank_l ?? null,
        min_temp: s.min_temp ?? null,
        max_temp: s.max_temp ?? null,
        min_ph: s.min_ph ?? null,
        max_ph: s.max_ph ?? null,
        min_kh: s.min_kh ?? null,
        max_kh: s.max_kh ?? null,
        min_gh: s.min_gh ?? null,
        max_gh: s.max_gh ?? null,
        max_size_cm: s.max_size_cm ?? null,
        schooling_min: s.schooling_min ?? null,
        temperament: s.temperament ?? null,
        water_zone: s.water_zone ?? null,
        light_level: s.light_level ?? null,
        co2_required: !!s.co2_required,
        growth_rate: s.growth_rate ?? null,
        difficulty: s.difficulty ?? null,
        notes_md: s.notes_md ?? null,
        source: s.source ?? 'aqualog-seed-v1'
    };
}

async function main() {
    const db = getDb();
    const data = await loadJson('species.json');
    let inserted = 0, updated = 0;

    for (const s of data) {
        const row = toRow(s);
        const existing = await db
            .selectFrom('species')
            .select(['id'])
            .where('scientific_name', '=', row.scientific_name)
            .executeTakeFirst();

        if (existing) {
            await db.updateTable('species')
                .set(row)
                .where('id', '=', existing.id)
                .execute();
            updated++;
        } else {
            await db.insertInto('species').values(row).execute();
            inserted++;
        }
    }

    console.log(`[OK] Species-Seed: ${inserted} neu, ${updated} aktualisiert (gesamt ${data.length}).`);
    await closeDb();
}

main().catch(async err => {
    console.error('Seed-Fehler:', err);
    await closeDb();
    process.exit(1);
});
