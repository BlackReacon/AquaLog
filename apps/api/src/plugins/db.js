import fp from 'fastify-plugin';
import { getDb, closeDb } from '../db/index.js';

async function dbPlugin(fastify) {
    const db = getDb();
    fastify.decorate('db', db);

    // Beim Shutdown verbindungs-pool schließen
    fastify.addHook('onClose', async () => {
        await closeDb();
    });
}

export default fp(dbPlugin, { name: 'db' });
