// Generator für Tank-gebundene Log-Routen (measurements, water_changes,
// stock_events). Alle drei haben dasselbe Muster:
//   GET    /api/tanks/:tankId/<resource>?from=&to=&limit=
//   POST   /api/tanks/:tankId/<resource>
//   PATCH  /api/<resource>/:id
//   DELETE /api/<resource>/:id
import { z } from 'zod';
import { ensureTankOwner } from '../services/ownership.js';

const querySchema = z.object({
    from: z.string().datetime().optional(),
    to: z.string().datetime().optional(),
    limit: z.coerce.number().int().min(1).max(1000).default(200)
});

export function buildLogRoutes({
    table,             // DB-Tabelle, z.B. 'water_changes'
    urlSegment,        // URL-Pfad-Segment, z.B. 'water-changes' (Default = table)
    timestampColumn,   // 'taken_at' | 'changed_at' | 'occurred_at'
    createSchema,      // zod-Schema für POST-Body
    updateSchema,      // zod-Schema für PATCH-Body (partial)
    toRow,             // (parsed, tankId) => DB-Insert-Row
    toPublic,          // (dbRow) => Response-Shape
    onAfterInsert      // (db, tankId, row, logger) => Promise
}) {
    const segment = urlSegment ?? table;
    return {
        nested: async function nested(fastify) {
            fastify.addHook('onRequest', fastify.authenticate);

            // Liste pro Tank
            fastify.get('/:tankId/' + segment, async (request) => {
                await ensureTankOwner(fastify.db, request.params.tankId, request.user.sub);
                const q = querySchema.parse(request.query);

                let query = fastify.db
                    .selectFrom(table)
                    .selectAll()
                    .where('tank_id', '=', Number(request.params.tankId));

                if (q.from) query = query.where(timestampColumn, '>=', new Date(q.from));
                if (q.to)   query = query.where(timestampColumn, '<=', new Date(q.to));

                const rows = await query
                    .orderBy(timestampColumn, 'desc')
                    .limit(q.limit)
                    .execute();
                return rows.map(toPublic);
            });

            // Anlegen
            fastify.post('/:tankId/' + segment, async (request, reply) => {
                await ensureTankOwner(fastify.db, request.params.tankId, request.user.sub);
                const data = createSchema.parse(request.body);
                const tankId = Number(request.params.tankId);
                const insert = await fastify.db
                    .insertInto(table)
                    .values(toRow(data, tankId))
                    .executeTakeFirst();
                const id = Number(insert.insertId);
                const row = await fastify.db
                    .selectFrom(table).selectAll()
                    .where('id', '=', id)
                    .executeTakeFirstOrThrow();
                
                if (onAfterInsert) {
                    onAfterInsert(fastify.db, tankId, row, fastify.log).catch(err => {
                        fastify.log.error({ err, table, id }, 'onAfterInsert Hook fehlgeschlagen');
                    });
                }

                return reply.code(201).send(toPublic(row));
            });
        },

        flat: async function flat(fastify) {
            fastify.addHook('onRequest', fastify.authenticate);

            async function loadOwned(request) {
                const id = Number(request.params.id);
                const row = await fastify.db
                    .selectFrom(table)
                    .innerJoin('tanks', 'tanks.id', `${table}.tank_id`)
                    .selectAll(table)
                    .where(`${table}.id`, '=', id)
                    .where('tanks.owner_user_id', '=', Number(request.user.sub))
                    .where('tanks.archived_at', 'is', null)
                    .executeTakeFirst();
                if (!row) {
                    const err = new Error('Eintrag nicht gefunden oder kein Zugriff.');
                    err.statusCode = 404;
                    err.name = 'NotFound';
                    throw err;
                }
                return row;
            }

            fastify.patch('/:id', async (request) => {
                const existing = await loadOwned(request);
                const partial = updateSchema.parse(request.body);
                const merged = toRow({ ...toPublic(existing), ...partial }, Number(existing.tank_id));
                delete merged.tank_id; // nicht ändern
                if (Object.keys(merged).length > 0) {
                    await fastify.db
                        .updateTable(table)
                        .set(merged)
                        .where('id', '=', Number(existing.id))
                        .execute();
                }
                const row = await fastify.db
                    .selectFrom(table).selectAll()
                    .where('id', '=', Number(existing.id))
                    .executeTakeFirstOrThrow();
                return toPublic(row);
            });

            fastify.delete('/:id', async (request, reply) => {
                const existing = await loadOwned(request);
                await fastify.db.deleteFrom(table).where('id', '=', Number(existing.id)).execute();
                return reply.code(204).send();
            });
        }
    };
}
