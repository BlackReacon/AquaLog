// Web-Push-Service. Initialisiert die VAPID-Keys einmalig beim Start
// und stellt sendToUser() für andere Module bereit. 410/404 vom Push-
// Provider bedeutet "Subscription tot" → wir löschen sie automatisch.
import webpush from 'web-push';
import { config } from '../config.js';

let initialized = false;

export function initPush(logger) {
    if (initialized) return;
    if (!config.VAPID_PUBLIC_KEY || !config.VAPID_PRIVATE_KEY) {
        logger?.warn?.('VAPID-Keys nicht gesetzt – Push-Versand deaktiviert (Reminders werden trotzdem gespeichert).');
        return;
    }
    webpush.setVapidDetails(
        config.VAPID_SUBJECT,
        config.VAPID_PUBLIC_KEY,
        config.VAPID_PRIVATE_KEY
    );
    initialized = true;
    logger?.info?.('Web-Push initialisiert');
}

export function isPushAvailable() {
    return initialized;
}

export function vapidPublicKey() {
    return config.VAPID_PUBLIC_KEY || null;
}

// payload: { title, body, url?, icon?, tag?, data? }
export async function sendToUser(db, userId, payload, logger) {
    if (!initialized) return { sent: 0, removed: 0, skipped: true };
    const subs = await db
        .selectFrom('push_subscriptions')
        .selectAll()
        .where('user_id', '=', Number(userId))
        .execute();

    let sent = 0;
    const dead = [];

    await Promise.all(subs.map(async (s) => {
        const subscription = {
            endpoint: s.endpoint,
            keys: { p256dh: s.p256dh, auth: s.auth }
        };
        try {
            await webpush.sendNotification(subscription, JSON.stringify(payload), {
                TTL: 60 * 60 * 24, // 1 Tag
                urgency: 'normal'
            });
            sent++;
        } catch (err) {
            // 404/410 → Subscription bei Push-Service nicht mehr gültig
            if (err?.statusCode === 404 || err?.statusCode === 410) {
                dead.push(s.id);
            } else {
                logger?.warn?.({ err, subId: s.id }, 'Push-Versand fehlgeschlagen');
            }
        }
    }));

    if (dead.length) {
        await db.deleteFrom('push_subscriptions').where('id', 'in', dead).execute();
    }

    return { sent, removed: dead.length, skipped: false };
}
