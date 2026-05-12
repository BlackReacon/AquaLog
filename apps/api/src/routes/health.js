import { sql } from 'kysely';

export default async function healthRoutes(fastify) {
    fastify.get('/healthz', async () => {
        return { status: 'ok', uptime: process.uptime() };
    });

    fastify.get('/readyz', async (request, reply) => {
        try {
            await sql`SELECT 1`.execute(fastify.db);
            return { status: 'ready', db: 'ok' };
        } catch (err) {
            request.log.error({ err }, 'DB not ready');
            return reply.code(503).send({ status: 'unready', db: 'unreachable' });
        }
    });
}
