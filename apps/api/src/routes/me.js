// Self-Service-DSGVO-Endpoints (Art. 17/20 DSGVO).
// /api/me/export liefert vollständigen User-Datendump,
// /api/me löscht Account, DB-Daten via Cascade und Foto-Dateien auf Disk.
import { rm } from 'node:fs/promises';
import { join } from 'node:path';
import { config } from '../config.js';
import { REFRESH_COOKIE } from '../services/tokens.js';

export default async function meRoutes(fastify) {
    fastify.addHook('onRequest', fastify.authenticate);

    fastify.get('/export', async (request) => {
        const userId = Number(request.user.sub);
        const db = fastify.db;

        const [
            user, tanks, ideals, settings,
            measurements, waterChanges, stockEvents,
            photos, reminders, alertRules, pushSubs
        ] = await Promise.all([
            db.selectFrom('users').selectAll().where('id', '=', userId).executeTakeFirstOrThrow(),
            db.selectFrom('tanks').selectAll().where('owner_user_id', '=', userId).execute(),
            db.selectFrom('tank_ideals')
                .innerJoin('tanks', 'tanks.id', 'tank_ideals.tank_id')
                .selectAll('tank_ideals').where('tanks.owner_user_id', '=', userId).execute(),
            db.selectFrom('tank_settings')
                .innerJoin('tanks', 'tanks.id', 'tank_settings.tank_id')
                .selectAll('tank_settings').where('tanks.owner_user_id', '=', userId).execute(),
            db.selectFrom('measurements')
                .innerJoin('tanks', 'tanks.id', 'measurements.tank_id')
                .selectAll('measurements').where('tanks.owner_user_id', '=', userId).execute(),
            db.selectFrom('water_changes')
                .innerJoin('tanks', 'tanks.id', 'water_changes.tank_id')
                .selectAll('water_changes').where('tanks.owner_user_id', '=', userId).execute(),
            db.selectFrom('stock_events')
                .innerJoin('tanks', 'tanks.id', 'stock_events.tank_id')
                .selectAll('stock_events').where('tanks.owner_user_id', '=', userId).execute(),
            db.selectFrom('photos')
                .innerJoin('tanks', 'tanks.id', 'photos.tank_id')
                .selectAll('photos').where('tanks.owner_user_id', '=', userId).execute(),
            db.selectFrom('reminders').selectAll().where('user_id', '=', userId).execute(),
            db.selectFrom('alert_rules')
                .innerJoin('tanks', 'tanks.id', 'alert_rules.tank_id')
                .selectAll('alert_rules').where('tanks.owner_user_id', '=', userId).execute(),
            // endpoint_hash ist internes Dedup-Feld; p256dh/auth sind Geräteschlüssel
            db.selectFrom('push_subscriptions')
                .select(['id', 'endpoint', 'user_agent', 'last_seen_at', 'created_at'])
                .where('user_id', '=', userId).execute()
        ]);

        delete user.password_hash;
        // DB-Spaltennamen auf camelCase normalisieren (konsistent mit /api/auth/me)
        user.displayName = user.display_name;
        delete user.display_name;

        return {
            exportedAt: new Date().toISOString(),
            user,
            tanks,
            tankIdeals: ideals,
            tankSettings: settings,
            measurements,
            waterChanges,
            stockEvents,
            photos,
            reminders,
            alertRules,
            pushSubscriptions: pushSubs
        };
    });

    fastify.delete('/', async (request, reply) => {
        const userId = Number(request.user.sub);

        // DB-Löschung: Cascade deckt refresh_tokens, tanks (→ alle Logs,
        // Foto-Metadaten, Reminders), push_subscriptions, org_members.
        await fastify.db.deleteFrom('users').where('id', '=', userId).execute();
        reply.clearCookie(REFRESH_COOKIE, { path: '/api/auth' });

        // Foto-Dateien auf Disk asynchron aufräumen (best-effort nach DB-Commit).
        // Alle Uploads eines Users liegen unter <PHOTOS_DIR>/<userId>/.
        rm(join(config.PHOTOS_DIR, String(userId)), { recursive: true, force: true })
            .catch(err => fastify.log.warn({ err, userId }, 'Foto-Cleanup nach Kontolöschung fehlgeschlagen'));

        return reply.code(204).send();
    });
}
