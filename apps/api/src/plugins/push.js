import fp from 'fastify-plugin';
import { initPush } from '../services/push.js';
import { startReminderCron } from '../services/reminder-scheduler.js';
import { config } from '../config.js';

async function pushPlugin(fastify) {
    initPush(fastify.log);

    if (config.NODE_ENV !== 'test' && config.REMINDERS_ENABLED) {
        const stop = startReminderCron(fastify.db, config.REMINDERS_CRON, fastify.log);
        fastify.addHook('onClose', async () => stop());
    }
}

export default fp(pushPlugin, { name: 'push', dependencies: ['db'] });
