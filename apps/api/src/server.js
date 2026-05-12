import Fastify from 'fastify';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import sensible from '@fastify/sensible';
import rateLimit from '@fastify/rate-limit';
import multipart from '@fastify/multipart';

import { config, corsOrigins } from './config.js';
import dbPlugin from './plugins/db.js';
import errorPlugin from './plugins/error.js';
import authPlugin from './plugins/auth.js';
import pushPlugin from './plugins/push.js';

import healthRoutes from './routes/health.js';
import authRoutes from './routes/auth.js';
import meRoutes from './routes/me.js';
import tankRoutes from './routes/tanks.js';
import migrationRoutes from './routes/migration.js';
import * as measurements from './routes/measurements.js';
import * as waterChanges from './routes/water-changes.js';
import * as stockEvents from './routes/stock-events.js';
import * as photos from './routes/photos.js';
import speciesRoutes from './routes/species.js';
import pushRoutes from './routes/push.js';
import reminderRoutes from './routes/reminders.js';

export async function buildApp(opts = {}) {
    const app = Fastify({
        logger: opts.logger ?? {
            level: config.LOG_LEVEL,
            transport: config.NODE_ENV === 'development'
                ? { target: 'pino-pretty', options: { colorize: true, translateTime: 'HH:MM:ss' } }
                : undefined
        },
        trustProxy: config.API_TRUST_PROXY,
        disableRequestLogging: config.NODE_ENV === 'test',
        bodyLimit: 1024 * 1024 // 1 MiB Default; Foto-Upload bekommt eigenen Limit
    });

    // Cross-cutting Plugins
    await app.register(sensible);
    await app.register(helmet, {
        contentSecurityPolicy: false // Frontend hat eigenes CSP via Caddy/Vite
    });
    await app.register(cors, {
        origin: corsOrigins,
        credentials: true,
        methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS']
    });
    await app.register(rateLimit, {
        max: config.NODE_ENV === 'test' ? 10000 : 200,
        timeWindow: '1 minute'
    });
    await app.register(multipart, {
        limits: { fileSize: config.PHOTOS_MAX_BYTES, files: 1 }
    });
    await app.register(errorPlugin);
    await app.register(dbPlugin);
    await app.register(authPlugin);
    await app.register(pushPlugin);

    // Routen
    await app.register(healthRoutes, { prefix: '/api' });
    await app.register(authRoutes, { prefix: '/api/auth' });
    await app.register(meRoutes, { prefix: '/api/me' });
    await app.register(tankRoutes, { prefix: '/api/tanks' });
    await app.register(migrationRoutes, { prefix: '/api/migration' });

    // Tank-gebundene Log-Routen: nested unter /api/tanks/:tankId,
    // flat unter /api/<resource>/:id für Update/Delete.
    await app.register(measurements.nested, { prefix: '/api/tanks' });
    await app.register(measurements.flat, { prefix: '/api/measurements' });
    await app.register(waterChanges.nested, { prefix: '/api/tanks' });
    await app.register(waterChanges.flat, { prefix: '/api/water-changes' });
    await app.register(stockEvents.nested, { prefix: '/api/tanks' });
    await app.register(stockEvents.flat, { prefix: '/api/stock-events' });
    await app.register(photos.nested, { prefix: '/api/tanks' });
    await app.register(photos.flat, { prefix: '/api/photos' });
    await app.register(speciesRoutes, { prefix: '/api/species' });
    await app.register(pushRoutes, { prefix: '/api/push' });
    await app.register(reminderRoutes, { prefix: '/api/reminders' });

    return app;
}

// Direktstart, wenn diese Datei selbst ausgeführt wird (nicht beim Import in Tests)
if (import.meta.url === `file://${process.argv[1]}`) {
    const app = await buildApp();
    try {
        await app.listen({ host: config.API_HOST, port: config.API_PORT });
    } catch (err) {
        app.log.error(err);
        process.exit(1);
    }

    for (const sig of ['SIGINT', 'SIGTERM']) {
        process.on(sig, async () => {
            app.log.info({ sig }, 'Shutdown-Signal empfangen');
            try { await app.close(); } catch { /* ignore */ }
            process.exit(0);
        });
    }
}
