import { z } from 'zod';

const querySchema = z.object({
    kind: z.enum(['fish', 'invert', 'plant']).optional(),
    q: z.string().max(80).optional(),
    difficulty: z.enum(['beginner', 'intermediate', 'advanced']).optional(),
    limit: z.coerce.number().int().min(1).max(200).default(50),
    offset: z.coerce.number().int().nonnegative().default(0)
});

const numField = v => (v === null || v === undefined ? null : Number(v));

function toPublic(row) {
    return {
        id: Number(row.id),
        kind: row.kind,
        scientificName: row.scientific_name,
        commonDe: row.common_de,
        commonEn: row.common_en,
        minTankL: row.min_tank_l ?? null,
        minTemp: numField(row.min_temp),
        maxTemp: numField(row.max_temp),
        minPh: numField(row.min_ph),
        maxPh: numField(row.max_ph),
        minKh: numField(row.min_kh),
        maxKh: numField(row.max_kh),
        minGh: numField(row.min_gh),
        maxGh: numField(row.max_gh),
        maxSizeCm: numField(row.max_size_cm),
        schoolingMin: row.schooling_min ?? null,
        temperament: row.temperament,
        waterZone: row.water_zone,
        lightLevel: row.light_level,
        co2Required: !!row.co2_required,
        growthRate: row.growth_rate,
        difficulty: row.difficulty,
        notes: row.notes_md
    };
}

export default async function speciesRoutes(fastify) {
    // Bewusst kein authenticate-Hook: Datenbank ist read-only öffentlich.
    fastify.get('/', async (request) => {
        const q = querySchema.parse(request.query);
        let query = fastify.db.selectFrom('species').selectAll();
        if (q.kind) query = query.where('kind', '=', q.kind);
        if (q.difficulty) query = query.where('difficulty', '=', q.difficulty);
        if (q.q) {
            const like = `%${q.q.replace(/[%_]/g, m => '\\' + m)}%`;
            query = query.where(eb => eb.or([
                eb('scientific_name', 'like', like),
                eb('common_de', 'like', like),
                eb('common_en', 'like', like)
            ]));
        }
        const rows = await query
            .orderBy('common_de', 'asc')
            .limit(q.limit)
            .offset(q.offset)
            .execute();

        const total = await fastify.db
            .selectFrom('species')
            .select(eb => eb.fn.count('id').as('count'))
            .executeTakeFirst();

        return {
            items: rows.map(toPublic),
            total: Number(total?.count ?? 0),
            limit: q.limit,
            offset: q.offset
        };
    });

    fastify.get('/:id', async (request, reply) => {
        const row = await fastify.db
            .selectFrom('species').selectAll()
            .where('id', '=', Number(request.params.id))
            .executeTakeFirst();
        if (!row) return reply.code(404).send({ error: 'NotFound', message: 'Spezies nicht gefunden.' });
        return toPublic(row);
    });
}
