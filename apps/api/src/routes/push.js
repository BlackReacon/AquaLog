import { z } from 'zod';
import { createHash } from 'node:crypto';
import { vapidPublicKey, isPushAvailable, sendToUser } from '../services/push.js';

const subscribeSchema = z.object({
    endpoint: z.string().url(),
    keys: z.object({
        p256dh: z.string().min(20),
        auth: z.string().min(20)
    })
});

function endpointHash(endpoint) {
    return createHash('sha256').update(endpoint).digest('hex');
}

export default async function pushRoutes(fastify) {
    // Public: VAPID-Public-Key fürs Frontend (kein Secret).
    fastify.get('/vapid-public-key', async () => {
        return { key: vapidPublicKey(), enabled: isPushAvailable() };
    });

    // Auth ab hier
    fastify.register(async (instance) => {
        instance.addHook('onRequest', fastify.authenticate);

        instance.post('/subscribe', async (request) => {
            const body = subscribeSchema.parse(request.body);
            const userId = Number(request.user.sub);
            const hash = endpointHash(body.endpoint);

            // UPSERT: bei gleicher endpoint_hash nur last_seen_at updaten
            const existing = await fastify.db
                .selectFrom('push_subscriptions')
                .select('id')
                .where('user_id', '=', userId)
                .where('endpoint_hash', '=', hash)
                .executeTakeFirst();

            if (existing) {
                await fastify.db
                    .updateTable('push_subscriptions')
                    .set({
                        p256dh: body.keys.p256dh,
                        auth: body.keys.auth,
                        user_agent: String(request.headers['user-agent'] || '').slice(0, 255),
                        last_seen_at: new Date()
                    })
                    .where('id', '=', existing.id)
                    .execute();
                return { id: Number(existing.id), refreshed: true };
            }

            const insert = await fastify.db
                .insertInto('push_subscriptions')
                .values({
                    user_id: userId,
                    endpoint: body.endpoint,
                    endpoint_hash: hash,
                    p256dh: body.keys.p256dh,
                    auth: body.keys.auth,
                    user_agent: String(request.headers['user-agent'] || '').slice(0, 255)
                })
                .executeTakeFirst();
            return { id: Number(insert.insertId), refreshed: false };
        });

        instance.delete('/subscribe', async (request, reply) => {
            const endpoint = request.body?.endpoint;
            const userId = Number(request.user.sub);
            if (endpoint) {
                await fastify.db
                    .deleteFrom('push_subscriptions')
                    .where('user_id', '=', userId)
                    .where('endpoint_hash', '=', endpointHash(endpoint))
                    .execute();
            } else {
                await fastify.db
                    .deleteFrom('push_subscriptions')
                    .where('user_id', '=', userId)
                    .execute();
            }
            return reply.code(204).send();
        });

        instance.post('/test', async (request, reply) => {
            const userId = Number(request.user.sub);
            const r = await sendToUser(fastify.db, userId, {
                title: 'AquaLog – Test',
                body: 'Push funktioniert! Du kannst Reminders und Alerts aktivieren.',
                tag: 'aqualog-test'
            }, fastify.log);
            if (r.skipped) {
                return reply.code(503).send({
                    error: 'PushDisabled',
                    message: 'Push-Versand ist nicht konfiguriert (VAPID-Keys fehlen).'
                });
            }
            return r;
        });
    });
}
