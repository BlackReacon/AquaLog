import { z } from 'zod';
import { PROFILES } from '@aqualog/shared';

// Akzeptiert v1 (Array von Messungen) und v2 (state mit tanks[]).
// Wir bleiben permissiv: viele Felder sind optional, da v1-Backups
// teils unvollständig sind.

const v1EntrySchema = z.object({
    date: z.string(),
    temp: z.union([z.number(), z.null()]).optional(),
    ph: z.union([z.number(), z.null()]).optional(),
    kh: z.union([z.number(), z.null()]).optional(),
    gh: z.union([z.number(), z.null()]).optional(),
    no2: z.union([z.number(), z.null()]).optional(),
    no3: z.union([z.number(), z.null()]).optional(),
    nh4: z.union([z.number(), z.null()]).optional(),
    co2: z.union([z.number(), z.null()]).optional(),
    notes: z.string().optional()
}).passthrough();

const v2EntrySchema = z.object({
    id: z.string().optional(),
    type: z.enum(['measurement', 'wc', 'stock']).optional(),
    date: z.string(),
    notes: z.string().optional(),
    timestamp: z.number().optional(),
    // wc
    wcPercent: z.number().optional(),
    // stock
    species: z.string().optional(),
    count: z.number().optional(),
    // measurement
    temp: z.union([z.number(), z.null()]).optional(),
    ph: z.union([z.number(), z.null()]).optional(),
    kh: z.union([z.number(), z.null()]).optional(),
    gh: z.union([z.number(), z.null()]).optional(),
    no2: z.union([z.number(), z.null()]).optional(),
    no3: z.union([z.number(), z.null()]).optional(),
    nh4: z.union([z.number(), z.null()]).optional(),
    co2: z.union([z.number(), z.null()]).optional()
}).passthrough();

const v2TankSchema = z.object({
    id: z.string().optional(),
    name: z.string().min(1).max(80),
    profile: z.enum(['freshwater', 'saltwater', 'brackish', 'custom']).default('freshwater'),
    ideal: z.record(z.string(), z.object({ min: z.number(), max: z.number() })).nullable().optional(),
    wcInterval: z.number().int().min(1).max(60).optional(),
    entries: z.array(v2EntrySchema).default([])
});

const v2StateSchema = z.object({
    version: z.literal(2),
    activeTankId: z.string().optional(),
    tanks: z.array(v2TankSchema).min(1),
    ui: z.object({}).passthrough().optional()
});

const importBodySchema = z.union([
    v2StateSchema,
    z.array(v1EntrySchema)  // v1: einfaches Messungs-Array
]);

function toDateTime(s) {
    // YYYY-MM-DD wird zu Mitternacht UTC; ISO-Strings durchgereicht
    if (!s) return new Date();
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return new Date(s + 'T00:00:00Z');
    const d = new Date(s);
    return isNaN(d.getTime()) ? new Date() : d;
}

export default async function migrationRoutes(fastify) {
    fastify.addHook('onRequest', fastify.authenticate);

    fastify.post('/import', async (request, reply) => {
        const userId = Number(request.user.sub);
        const parsed = importBodySchema.parse(request.body);

        // Original 90 Tage archivieren – falls die Migration je revidiert
        // werden muss, hat man die Quelle.
        await fastify.db
            .insertInto('migration_archive')
            .values({
                user_id: userId,
                original_json: JSON.stringify(request.body),
                source: Array.isArray(parsed) ? 'localstorage_v1' : 'localstorage_v2'
            })
            .execute();

        // v1 → v2-Form umschreiben
        const tanks = Array.isArray(parsed)
            ? [{
                name: 'Importiertes Becken',
                profile: 'freshwater',
                wcInterval: 7,
                entries: parsed.map(e => ({ ...e, type: 'measurement' }))
            }]
            : parsed.tanks;

        const summary = { tanks: 0, measurements: 0, waterChanges: 0, stockEvents: 0 };

        await fastify.db.transaction().execute(async (trx) => {
            for (const t of tanks) {
                const insert = await trx
                    .insertInto('tanks')
                    .values({
                        owner_user_id: userId,
                        owner_org_id: null,
                        name: t.name,
                        profile: t.profile,
                        notes: null
                    })
                    .executeTakeFirst();
                const tankId = Number(insert.insertId);
                summary.tanks++;

                // Idealwerte: Profil-Default oder custom-Override
                const ranges = (t.profile === 'custom' && t.ideal)
                    ? t.ideal
                    : PROFILES[t.profile]?.ranges;
                if (ranges) {
                    await trx
                        .insertInto('tank_ideals')
                        .values(Object.entries(ranges).map(([param, r]) => ({
                            tank_id: tankId, param, min_val: r.min, max_val: r.max
                        })))
                        .execute();
                }

                // Settings
                await trx
                    .insertInto('tank_settings')
                    .values({
                        tank_id: tankId,
                        wc_interval_days: t.wcInterval ?? 7,
                        wc_target_pct: 30
                    })
                    .execute();

                // Entries → measurements/water_changes/stock_events
                const measurements = [];
                const wcs = [];
                const stocks = [];

                for (const e of (t.entries || [])) {
                    const when = toDateTime(e.date);
                    if (e.type === 'wc') {
                        if (typeof e.wcPercent === 'number' && e.wcPercent >= 1 && e.wcPercent <= 100) {
                            wcs.push({
                                tank_id: tankId,
                                changed_at: when,
                                percent: Math.round(e.wcPercent),
                                volume_l: null,
                                notes: e.notes ?? null
                            });
                        }
                    } else if (e.type === 'stock') {
                        if (typeof e.count === 'number' && e.count !== 0) {
                            stocks.push({
                                tank_id: tankId,
                                occurred_at: when,
                                action: e.count > 0 ? 'add' : 'remove',
                                species_id: null,
                                custom_name: e.species ?? null,
                                count: Math.abs(e.count),
                                notes: e.notes ?? null
                            });
                        }
                    } else {
                        // Default: Messung
                        measurements.push({
                            tank_id: tankId,
                            taken_at: when,
                            temp: e.temp ?? null,
                            ph:   e.ph   ?? null,
                            kh:   e.kh   ?? null,
                            gh:   e.gh   ?? null,
                            no2:  e.no2  ?? null,
                            no3:  e.no3  ?? null,
                            nh4:  e.nh4  ?? null,
                            co2:  e.co2  ?? null,
                            notes: e.notes ?? null
                        });
                    }
                }

                if (measurements.length) {
                    await trx.insertInto('measurements').values(measurements).execute();
                    summary.measurements += measurements.length;
                }
                if (wcs.length) {
                    await trx.insertInto('water_changes').values(wcs).execute();
                    summary.waterChanges += wcs.length;
                }
                if (stocks.length) {
                    await trx.insertInto('stock_events').values(stocks).execute();
                    summary.stockEvents += stocks.length;
                }
            }
        });

        return reply.code(201).send({ status: 'imported', summary });
    });
}
