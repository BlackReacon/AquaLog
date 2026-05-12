import { z } from 'zod';
import { ensureTankOwner } from '../services/ownership.js';
import { computeNextFireAt, fireMessage } from '../services/reminder-scheduler.js';
import { sendToUser } from '../services/push.js';

const scheduleSchema = z.discriminatedUnion('rule', [
    z.object({
        rule: z.literal('once'),
        at: z.string().datetime()
    }),
    z.object({
        rule: z.literal('interval'),
        intervalDays: z.number().int().min(1).max(365),
        time: z.string().regex(/^\d{1,2}:\d{2}$/).default('09:00')
    }),
    z.object({
        rule: z.literal('weekday'),
        weekdays: z.array(z.number().int().min(0).max(6)).min(1).max(7),
        time: z.string().regex(/^\d{1,2}:\d{2}$/).default('09:00')
    })
]);

const createSchema = z.object({
    tankId: z.number().int().positive().nullable().optional(),
    kind: z.enum(['water_change', 'test', 'filter_clean', 'fertilize', 'custom']),
    label: z.string().min(1).max(120),
    schedule: scheduleSchema,
    active: z.boolean().default(true)
});

const updateSchema = createSchema.partial();

function publicReminder(row) {
    return {
        id: Number(row.id),
        tankId: row.tank_id !== null ? Number(row.tank_id) : null,
        kind: row.kind,
        label: row.label,
        schedule: typeof row.schedule_json === 'string'
            ? JSON.parse(row.schedule_json)
            : row.schedule_json,
        nextFireAt: row.next_fire_at instanceof Date ? row.next_fire_at.toISOString() : String(row.next_fire_at),
        lastFiredAt: row.last_fired_at
            ? (row.last_fired_at instanceof Date ? row.last_fired_at.toISOString() : String(row.last_fired_at))
            : null,
        active: !!row.active,
        createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at)
    };
}

export default async function reminderRoutes(fastify) {
    fastify.addHook('onRequest', fastify.authenticate);

    fastify.get('/', async (request) => {
        const rows = await fastify.db
            .selectFrom('reminders')
            .selectAll()
            .where('user_id', '=', Number(request.user.sub))
            .orderBy('next_fire_at', 'asc')
            .execute();
        return rows.map(publicReminder);
    });

    fastify.post('/', async (request, reply) => {
        const data = createSchema.parse(request.body);
        const userId = Number(request.user.sub);

        if (data.tankId) {
            await ensureTankOwner(fastify.db, data.tankId, userId);
        }

        const next = computeNextFireAt(data.schedule, new Date());
        if (!next) {
            return reply.code(400).send({
                error: 'BadRequest',
                message: 'Schedule liefert keinen zukünftigen Auslösezeitpunkt.'
            });
        }

        const insert = await fastify.db
            .insertInto('reminders')
            .values({
                user_id: userId,
                tank_id: data.tankId ?? null,
                kind: data.kind,
                label: data.label,
                schedule_json: JSON.stringify(data.schedule),
                next_fire_at: next,
                active: data.active
            })
            .executeTakeFirst();

        const created = await fastify.db
            .selectFrom('reminders').selectAll()
            .where('id', '=', Number(insert.insertId))
            .executeTakeFirstOrThrow();
        return reply.code(201).send(publicReminder(created));
    });

    fastify.patch('/:id', async (request, reply) => {
        const userId = Number(request.user.sub);
        const id = Number(request.params.id);
        const existing = await fastify.db
            .selectFrom('reminders').selectAll()
            .where('id', '=', id).where('user_id', '=', userId)
            .executeTakeFirst();
        if (!existing) {
            return reply.code(404).send({ error: 'NotFound', message: 'Reminder nicht gefunden.' });
        }

        const data = updateSchema.parse(request.body);
        const update = {};
        if (data.label !== undefined) update.label = data.label;
        if (data.kind !== undefined) update.kind = data.kind;
        if (data.active !== undefined) update.active = data.active;
        if (data.tankId !== undefined) {
            if (data.tankId !== null) await ensureTankOwner(fastify.db, data.tankId, userId);
            update.tank_id = data.tankId;
        }
        if (data.schedule !== undefined) {
            update.schedule_json = JSON.stringify(data.schedule);
            const next = computeNextFireAt(data.schedule, new Date());
            if (!next) return reply.code(400).send({ error: 'BadRequest', message: 'Schedule ungültig.' });
            update.next_fire_at = next;
        }

        if (Object.keys(update).length > 0) {
            await fastify.db.updateTable('reminders').set(update).where('id', '=', id).execute();
        }
        const updated = await fastify.db
            .selectFrom('reminders').selectAll()
            .where('id', '=', id).executeTakeFirstOrThrow();
        return publicReminder(updated);
    });

    fastify.delete('/:id', async (request, reply) => {
        const userId = Number(request.user.sub);
        const id = Number(request.params.id);
        const r = await fastify.db
            .deleteFrom('reminders')
            .where('id', '=', id).where('user_id', '=', userId)
            .executeTakeFirst();
        if (!Number(r.numDeletedRows)) {
            return reply.code(404).send({ error: 'NotFound', message: 'Reminder nicht gefunden.' });
        }
        return reply.code(204).send();
    });

    // Manuell auslösen (für Test-Zwecke und „mach jetzt nochmal Push")
    fastify.post('/:id/fire', async (request, reply) => {
        const userId = Number(request.user.sub);
        const id = Number(request.params.id);
        const reminder = await fastify.db
            .selectFrom('reminders').selectAll()
            .where('id', '=', id).where('user_id', '=', userId)
            .executeTakeFirst();
        if (!reminder) {
            return reply.code(404).send({ error: 'NotFound', message: 'Reminder nicht gefunden.' });
        }
        const out = await sendToUser(fastify.db, userId, fireMessage(reminder), fastify.log);
        return { ...out, reminderId: id };
    });
}
