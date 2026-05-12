import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { dropAllAppTables, migrateToLatest, truncateData } from './_db-helpers.js';
import { getDb, closeDb } from '../db/index.js';
import { buildApp } from '../server.js';
import { computeNextFireAt, tickReminders } from '../services/reminder-scheduler.js';

let app;

async function authedHeaders() {
    const res = await app.inject({
        method: 'POST', url: '/api/auth/register',
        payload: {
            email: `r${Math.random().toString(36).slice(2)}@example.com`,
            password: 'super-secret-passphrase-123!',
            displayName: 'ReminderTest'
        }
    });
    return { authorization: `Bearer ${res.json().accessToken}`, _userId: res.json().user.id };
}

async function makeTank(headers) {
    const r = await app.inject({
        method: 'POST', url: '/api/tanks', headers,
        payload: { name: 'ReminderTank', profile: 'freshwater' }
    });
    return r.json().id;
}

beforeAll(async () => {
    const db = getDb();
    await dropAllAppTables(db);
    await migrateToLatest(db);
    app = await buildApp({ logger: false });
    await app.ready();
});

afterAll(async () => {
    await app?.close();
    await closeDb();
});

beforeEach(async () => {
    await truncateData(getDb());
});

describe('computeNextFireAt', () => {
    it('rule=once: gibt Datum zurück wenn in Zukunft', () => {
        const future = new Date(Date.now() + 60_000).toISOString();
        const r = computeNextFireAt({ rule: 'once', at: future });
        expect(r).toBeInstanceOf(Date);
    });

    it('rule=once: null wenn in Vergangenheit', () => {
        const past = new Date(Date.now() - 60_000).toISOString();
        expect(computeNextFireAt({ rule: 'once', at: past })).toBeNull();
    });

    it('rule=interval: nimmt heutige Uhrzeit, falls noch in Zukunft', () => {
        const noon = new Date('2026-05-04T08:00:00Z'); // 08:00 UTC
        const r = computeNextFireAt({ rule: 'interval', intervalDays: 7, time: '09:00' }, noon);
        expect(r.toISOString()).toBe('2026-05-04T09:00:00.000Z');
    });

    it('rule=interval: legt N Tage drauf, falls Uhrzeit schon vorbei', () => {
        const eve = new Date('2026-05-04T20:00:00Z');
        const r = computeNextFireAt({ rule: 'interval', intervalDays: 3, time: '09:00' }, eve);
        expect(r.toISOString()).toBe('2026-05-07T09:00:00.000Z');
    });

    it('rule=weekday: findet nächsten passenden Wochentag', () => {
        // 2026-05-04 ist Montag (Tag 1). Reminder Mo+Do (1,4) zur 09:00.
        const monMorning = new Date('2026-05-04T07:00:00Z');
        const next = computeNextFireAt(
            { rule: 'weekday', weekdays: [1, 4], time: '09:00' }, monMorning
        );
        expect(next.toISOString()).toBe('2026-05-04T09:00:00.000Z');

        // Nach Montag-Mittag: Donnerstag-09:00
        const monNoon = new Date('2026-05-04T12:00:00Z');
        const next2 = computeNextFireAt(
            { rule: 'weekday', weekdays: [1, 4], time: '09:00' }, monNoon
        );
        expect(next2.toISOString()).toBe('2026-05-07T09:00:00.000Z');
    });
});

describe('Reminder-Routes', () => {
    it('legt Reminder an und liefert next_fire_at', async () => {
        const headers = await authedHeaders();
        const tankId = await makeTank(headers);

        const res = await app.inject({
            method: 'POST', url: '/api/reminders', headers,
            payload: {
                tankId, kind: 'water_change', label: 'Wöchentlicher Wasserwechsel',
                schedule: { rule: 'interval', intervalDays: 7, time: '18:00' }
            }
        });
        expect(res.statusCode).toBe(201);
        const body = res.json();
        expect(body.label).toBe('Wöchentlicher Wasserwechsel');
        expect(body.tankId).toBe(tankId);
        expect(body.active).toBe(true);
        expect(body.schedule.rule).toBe('interval');
        expect(typeof body.nextFireAt).toBe('string');
    });

    it('listet nur eigene Reminder', async () => {
        const a = await authedHeaders();
        const b = await authedHeaders();
        const tankA = await makeTank(a);
        await app.inject({
            method: 'POST', url: '/api/reminders', headers: a,
            payload: { tankId: tankA, kind: 'test', label: 'A',
                schedule: { rule: 'interval', intervalDays: 7, time: '09:00' } }
        });
        const list = await app.inject({ method: 'GET', url: '/api/reminders', headers: b });
        expect(list.json()).toHaveLength(0);
    });

    it('PATCH aktualisiert Schedule + neuberechnet next_fire_at', async () => {
        const headers = await authedHeaders();
        const tankId = await makeTank(headers);
        const created = await app.inject({
            method: 'POST', url: '/api/reminders', headers,
            payload: { tankId, kind: 'fertilize', label: 'Düngen',
                schedule: { rule: 'interval', intervalDays: 7, time: '09:00' } }
        });
        const id = created.json().id;
        const before = created.json().nextFireAt;

        const patched = await app.inject({
            method: 'PATCH', url: `/api/reminders/${id}`, headers,
            payload: { schedule: { rule: 'interval', intervalDays: 1, time: '10:00' } }
        });
        expect(patched.statusCode).toBe(200);
        expect(patched.json().schedule.intervalDays).toBe(1);
        expect(patched.json().schedule.time).toBe('10:00');
        expect(patched.json().nextFireAt).not.toBe(before);
    });

    it('DELETE löscht Reminder', async () => {
        const headers = await authedHeaders();
        const tankId = await makeTank(headers);
        const r = await app.inject({
            method: 'POST', url: '/api/reminders', headers,
            payload: { tankId, kind: 'test', label: 'X',
                schedule: { rule: 'interval', intervalDays: 1, time: '09:00' } }
        });
        const del = await app.inject({
            method: 'DELETE', url: `/api/reminders/${r.json().id}`, headers
        });
        expect(del.statusCode).toBe(204);
    });

    it('verhindert Reminder für fremdes Becken (404)', async () => {
        const a = await authedHeaders();
        const b = await authedHeaders();
        const tankA = await makeTank(a);
        const r = await app.inject({
            method: 'POST', url: '/api/reminders', headers: b,
            payload: { tankId: tankA, kind: 'test', label: 'X',
                schedule: { rule: 'interval', intervalDays: 1, time: '09:00' } }
        });
        expect(r.statusCode).toBe(404);
    });
});

describe('tickReminders (cron-tick)', () => {
    it('verarbeitet fällige Reminder und setzt next_fire_at neu', async () => {
        const db = getDb();
        const headers = await authedHeaders();
        const tankId = await makeTank(headers);
        await app.inject({
            method: 'POST', url: '/api/reminders', headers,
            payload: { tankId, kind: 'test', label: 'Tick-Test',
                schedule: { rule: 'interval', intervalDays: 1, time: '09:00' } }
        });

        // next_fire_at künstlich in die Vergangenheit schieben
        await db.updateTable('reminders')
            .set({ next_fire_at: new Date(Date.now() - 60_000) })
            .execute();

        const out = await tickReminders(db, null);
        expect(out.processed).toBe(1);

        const after = await db.selectFrom('reminders').selectAll().executeTakeFirstOrThrow();
        expect(after.last_fired_at).not.toBeNull();
        expect(new Date(after.next_fire_at).getTime()).toBeGreaterThan(Date.now());
    });

    it('deaktiviert once-Reminder nach Auslösung', async () => {
        const db = getDb();
        const headers = await authedHeaders();
        const tankId = await makeTank(headers);
        const future = new Date(Date.now() + 60_000).toISOString();
        await app.inject({
            method: 'POST', url: '/api/reminders', headers,
            payload: { tankId, kind: 'test', label: 'Once',
                schedule: { rule: 'once', at: future } }
        });
        await db.updateTable('reminders')
            .set({ next_fire_at: new Date(Date.now() - 60_000) })
            .execute();

        await tickReminders(db, null);
        const after = await db.selectFrom('reminders').selectAll().executeTakeFirstOrThrow();
        expect(!!after.active).toBe(false);
    });
});

describe('Push-Subscribe (DB-Path, ohne Versand)', () => {
    it('legt Subscription an und ist idempotent (Re-Subscribe = refreshed:true)', async () => {
        const headers = await authedHeaders();
        const sub = {
            endpoint: 'https://push.example.com/abc123',
            keys: {
                p256dh: 'BOg-bohEr8KP3W1jUe_8oNcExampleP256dhKey0123456789abcdefAA',
                auth: 'AABBCCDDEEFFGGHH00112233'
            }
        };
        const r1 = await app.inject({
            method: 'POST', url: '/api/push/subscribe', headers, payload: sub
        });
        expect(r1.statusCode).toBe(200);
        expect(r1.json().refreshed).toBe(false);

        const r2 = await app.inject({
            method: 'POST', url: '/api/push/subscribe', headers, payload: sub
        });
        expect(r2.statusCode).toBe(200);
        expect(r2.json().refreshed).toBe(true);
    });

    it('public VAPID-Key-Endpoint verfügbar (auch ohne Auth)', async () => {
        const r = await app.inject({ method: 'GET', url: '/api/push/vapid-public-key' });
        expect(r.statusCode).toBe(200);
        expect(r.json()).toHaveProperty('enabled');
    });
});
