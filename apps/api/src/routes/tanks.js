import { z } from 'zod';
import { tankSchemas, PROFILES } from '@aqualog/shared';
import { ensureTankOwner } from '../services/ownership.js';

function publicTank(t) {
    return {
        id: Number(t.id),
        name: t.name,
        profile: t.profile,
        volumeL: t.volume_l !== null ? Number(t.volume_l) : null,
        lengthCm: t.length_cm !== null ? Number(t.length_cm) : null,
        widthCm: t.width_cm !== null ? Number(t.width_cm) : null,
        heightCm: t.height_cm !== null ? Number(t.height_cm) : null,
        substrateL: t.substrate_l !== null ? Number(t.substrate_l) : null,
        hardscapeL: t.hardscape_l !== null ? Number(t.hardscape_l) : null,
        setupDate: t.setup_date instanceof Date
            ? t.setup_date.toISOString().slice(0, 10)
            : (t.setup_date ?? null),
        notes: t.notes ?? null,
        createdAt: t.created_at instanceof Date ? t.created_at.toISOString() : String(t.created_at),
        updatedAt: t.updated_at instanceof Date ? t.updated_at.toISOString() : String(t.updated_at)
    };
}

const idealsBodySchema = z.record(
    z.string(),
    z.object({ min: z.number().finite(), max: z.number().finite() })
);

const settingsBodySchema = z.object({
    wcIntervalDays: z.number().int().min(1).max(60),
    wcTargetPct: z.number().int().min(1).max(100)
});

export default async function tankRoutes(fastify) {
    fastify.addHook('onRequest', fastify.authenticate);

    // ── Liste eigener Becken ──
    fastify.get('/', async (request) => {
        const rows = await fastify.db
            .selectFrom('tanks')
            .selectAll()
            .where('owner_user_id', '=', Number(request.user.sub))
            .where('archived_at', 'is', null)
            .orderBy('created_at', 'asc')
            .execute();
        return rows.map(publicTank);
    });

    // ── Neues Becken anlegen ──
    fastify.post('/', async (request, reply) => {
        const data = tankSchemas.tankCreateSchema.parse(request.body);
        const userId = Number(request.user.sub);

        const insert = await fastify.db
            .insertInto('tanks')
            .values({
                owner_user_id: userId,
                owner_org_id: null,
                name: data.name,
                profile: data.profile,
                volume_l: data.volumeL ?? null,
                length_cm: data.lengthCm ?? null,
                width_cm: data.widthCm ?? null,
                height_cm: data.heightCm ?? null,
                substrate_l: data.substrateL ?? null,
                hardscape_l: data.hardscapeL ?? null,
                setup_date: data.setupDate ?? null,
                notes: data.notes ?? null
            })
            .executeTakeFirst();

        const tankId = Number(insert.insertId);
        const ranges = data.profile !== 'custom' ? PROFILES[data.profile].ranges : null;
        if (ranges) {
            await fastify.db
                .insertInto('tank_ideals')
                .values(Object.entries(ranges).map(([param, r]) => ({
                    tank_id: tankId, param, min_val: r.min, max_val: r.max
                })))
                .execute();
        }
        await fastify.db
            .insertInto('tank_settings')
            .values({ tank_id: tankId })
            .execute();

        const created = await fastify.db
            .selectFrom('tanks').selectAll()
            .where('id', '=', tankId)
            .executeTakeFirstOrThrow();
        return reply.code(201).send(publicTank(created));
    });

    // ── Becken-Details ──
    fastify.get('/:id', async (request) => {
        const tank = await ensureTankOwner(fastify.db, request.params.id, request.user.sub);
        return publicTank(tank);
    });

    // ── Update ──
    fastify.patch('/:id', async (request) => {
        await ensureTankOwner(fastify.db, request.params.id, request.user.sub);
        const data = tankSchemas.tankUpdateSchema.parse(request.body);

        const update = {
            ...(data.name !== undefined && { name: data.name }),
            ...(data.profile !== undefined && { profile: data.profile }),
            ...(data.volumeL !== undefined && { volume_l: data.volumeL ?? null }),
            ...(data.lengthCm !== undefined && { length_cm: data.lengthCm ?? null }),
            ...(data.widthCm !== undefined && { width_cm: data.widthCm ?? null }),
            ...(data.heightCm !== undefined && { height_cm: data.heightCm ?? null }),
            ...(data.substrateL !== undefined && { substrate_l: data.substrateL ?? null }),
            ...(data.hardscapeL !== undefined && { hardscape_l: data.hardscapeL ?? null }),
            ...(data.setupDate !== undefined && { setup_date: data.setupDate ?? null }),
            ...(data.notes !== undefined && { notes: data.notes ?? null })
        };

        if (Object.keys(update).length > 0) {
            await fastify.db
                .updateTable('tanks')
                .set(update)
                .where('id', '=', Number(request.params.id))
                .execute();
        }

        const tank = await fastify.db
            .selectFrom('tanks').selectAll()
            .where('id', '=', Number(request.params.id))
            .executeTakeFirstOrThrow();
        return publicTank(tank);
    });

    // ── Soft-Delete ──
    fastify.delete('/:id', async (request, reply) => {
        await ensureTankOwner(fastify.db, request.params.id, request.user.sub);
        await fastify.db
            .updateTable('tanks')
            .set({ archived_at: new Date() })
            .where('id', '=', Number(request.params.id))
            .execute();
        return reply.code(204).send();
    });

    // ── Idealwerte ──
    fastify.get('/:id/ideals', async (request) => {
        await ensureTankOwner(fastify.db, request.params.id, request.user.sub);
        const rows = await fastify.db
            .selectFrom('tank_ideals')
            .select(['param', 'min_val', 'max_val'])
            .where('tank_id', '=', Number(request.params.id))
            .execute();
        return Object.fromEntries(rows.map(r => [r.param, { min: Number(r.min_val), max: Number(r.max_val) }]));
    });

    fastify.put('/:id/ideals', async (request) => {
        await ensureTankOwner(fastify.db, request.params.id, request.user.sub);
        const data = idealsBodySchema.parse(request.body);
        const tankId = Number(request.params.id);

        await fastify.db.transaction().execute(async (trx) => {
            await trx.deleteFrom('tank_ideals').where('tank_id', '=', tankId).execute();
            const rows = Object.entries(data).map(([param, r]) => ({
                tank_id: tankId, param, min_val: r.min, max_val: r.max
            }));
            if (rows.length) await trx.insertInto('tank_ideals').values(rows).execute();
        });

        return data;
    });

    // ── Settings ──
    fastify.get('/:id/settings', async (request) => {
        await ensureTankOwner(fastify.db, request.params.id, request.user.sub);
        const row = await fastify.db
            .selectFrom('tank_settings')
            .selectAll()
            .where('tank_id', '=', Number(request.params.id))
            .executeTakeFirst();
        return {
            wcIntervalDays: row?.wc_interval_days ?? 7,
            wcTargetPct: row?.wc_target_pct ?? 30
        };
    });

    fastify.put('/:id/settings', async (request) => {
        await ensureTankOwner(fastify.db, request.params.id, request.user.sub);
        const data = settingsBodySchema.parse(request.body);
        const tankId = Number(request.params.id);

        await fastify.db
            .insertInto('tank_settings')
            .values({
                tank_id: tankId,
                wc_interval_days: data.wcIntervalDays,
                wc_target_pct: data.wcTargetPct
            })
            .onDuplicateKeyUpdate({
                wc_interval_days: data.wcIntervalDays,
                wc_target_pct: data.wcTargetPct
            })
            .execute();

        return data;
    });
}
