import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../server.js';
import { getDb, closeDb } from '../db/index.js';
import { dropAllAppTables, migrateToLatest, truncateData } from './_db-helpers.js';

let app;

async function authedHeaders() {
    const res = await app.inject({
        method: 'POST',
        url: '/api/auth/register',
        payload: {
            email: `u${Math.random().toString(36).slice(2)}@example.com`,
            password: 'super-secret-passphrase-123!',
            displayName: 'TestUser'
        }
    });
    if (res.statusCode !== 201) throw new Error('register failed: ' + res.body);
    return { authorization: `Bearer ${res.json().accessToken}` };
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

describe('Tank CRUD', () => {
    it('legt ein Becken an, holt Liste, Idealwerte und Settings', async () => {
        const headers = await authedHeaders();

        const create = await app.inject({
            method: 'POST',
            url: '/api/tanks',
            headers,
            payload: { name: 'Mein 60L', profile: 'freshwater', volumeL: 60 }
        });
        expect(create.statusCode).toBe(201);
        const tank = create.json();
        expect(tank.name).toBe('Mein 60L');
        expect(tank.volumeL).toBe(60);

        const list = await app.inject({ method: 'GET', url: '/api/tanks', headers });
        expect(list.statusCode).toBe(200);
        expect(list.json()).toHaveLength(1);

        const ideals = await app.inject({ method: 'GET', url: `/api/tanks/${tank.id}/ideals`, headers });
        expect(ideals.statusCode).toBe(200);
        const idealsBody = ideals.json();
        expect(idealsBody.ph.min).toBe(6.5);
        expect(idealsBody.temp.max).toBe(26);

        const settings = await app.inject({ method: 'GET', url: `/api/tanks/${tank.id}/settings`, headers });
        expect(settings.json()).toEqual({ wcIntervalDays: 7, wcTargetPct: 30 });
    });

    it('verhindert Zugriff auf fremde Becken (404)', async () => {
        const a = await authedHeaders();
        const b = await authedHeaders();
        const created = await app.inject({
            method: 'POST', url: '/api/tanks', headers: a,
            payload: { name: 'A-Becken', profile: 'freshwater' }
        });
        const tankId = created.json().id;

        const got = await app.inject({ method: 'GET', url: `/api/tanks/${tankId}`, headers: b });
        expect(got.statusCode).toBe(404);

        const patched = await app.inject({
            method: 'PATCH', url: `/api/tanks/${tankId}`, headers: b,
            payload: { name: 'Hijack' }
        });
        expect(patched.statusCode).toBe(404);
    });

    it('lehnt Anonymous-Aufrufe ab (401)', async () => {
        const r = await app.inject({ method: 'GET', url: '/api/tanks' });
        expect(r.statusCode).toBe(401);
    });

    it('Settings können geupdated werden', async () => {
        const headers = await authedHeaders();
        const tank = (await app.inject({
            method: 'POST', url: '/api/tanks', headers,
            payload: { name: 'X', profile: 'freshwater' }
        })).json();

        const r = await app.inject({
            method: 'PUT', url: `/api/tanks/${tank.id}/settings`, headers,
            payload: { wcIntervalDays: 14, wcTargetPct: 50 }
        });
        expect(r.statusCode).toBe(200);
        expect(r.json()).toEqual({ wcIntervalDays: 14, wcTargetPct: 50 });
    });
});

describe('Measurement / Water-Change / Stock CRUD', () => {
    let headers, tankId;
    beforeEach(async () => {
        headers = await authedHeaders();
        const tank = (await app.inject({
            method: 'POST', url: '/api/tanks', headers,
            payload: { name: 'Log-Becken', profile: 'freshwater' }
        })).json();
        tankId = tank.id;
    });

    it('legt Messung an und liefert sie zurück', async () => {
        const create = await app.inject({
            method: 'POST', url: `/api/tanks/${tankId}/measurements`, headers,
            payload: { takenAt: '2026-05-03T08:00:00.000Z', temp: 25.4, ph: 7.1, no3: 18 }
        });
        expect(create.statusCode).toBe(201);
        expect(create.json().temp).toBe(25.4);

        const list = await app.inject({
            method: 'GET', url: `/api/tanks/${tankId}/measurements`, headers
        });
        expect(list.json()).toHaveLength(1);
    });

    it('legt Wasserwechsel an und löscht ihn wieder', async () => {
        const create = await app.inject({
            method: 'POST', url: `/api/tanks/${tankId}/water-changes`, headers,
            payload: { changedAt: '2026-05-03T08:00:00.000Z', percent: 30 }
        });
        const id = create.json().id;
        const del = await app.inject({
            method: 'DELETE', url: `/api/water-changes/${id}`, headers
        });
        expect(del.statusCode).toBe(204);
        const list = await app.inject({
            method: 'GET', url: `/api/tanks/${tankId}/water-changes`, headers
        });
        expect(list.json()).toHaveLength(0);
    });

    it('Stock-Event mit add/remove', async () => {
        const r = await app.inject({
            method: 'POST', url: `/api/tanks/${tankId}/stock-events`, headers,
            payload: { occurredAt: '2026-05-03T08:00:00.000Z', action: 'add', customName: 'Neon Tetra', count: 10 }
        });
        expect(r.statusCode).toBe(201);
        expect(r.json().action).toBe('add');
        expect(r.json().count).toBe(10);
    });

    it('verhindert Zugriff auf fremde Logs (404)', async () => {
        const create = await app.inject({
            method: 'POST', url: `/api/tanks/${tankId}/measurements`, headers,
            payload: { takenAt: '2026-05-03T08:00:00.000Z', temp: 25 }
        });
        const id = create.json().id;
        const otherHeaders = await authedHeaders();
        const r = await app.inject({
            method: 'DELETE', url: `/api/measurements/${id}`, headers: otherHeaders
        });
        expect(r.statusCode).toBe(404);
    });
});

describe('Migration-Endpoint', () => {
    it('importiert v2-LocalStorage-State und archiviert das Original', async () => {
        const headers = await authedHeaders();
        const v2State = {
            version: 2,
            activeTankId: 'tank-1',
            tanks: [{
                id: 'tank-1',
                name: 'Importiertes Becken',
                profile: 'freshwater',
                wcInterval: 10,
                entries: [
                    { id: 'e1', type: 'measurement', date: '2026-04-25',
                      temp: 25, ph: 7.0, kh: 5, no3: 12, notes: 'foo' },
                    { id: 'e2', type: 'wc', date: '2026-04-30', wcPercent: 30 },
                    { id: 'e3', type: 'stock', date: '2026-04-20',
                      species: 'Neon Tetra', count: 8 },
                    { id: 'e4', type: 'stock', date: '2026-04-22',
                      species: 'Endler', count: -2 }
                ]
            }]
        };

        const r = await app.inject({
            method: 'POST', url: '/api/migration/import', headers, payload: v2State
        });
        expect(r.statusCode).toBe(201);
        expect(r.json().summary).toEqual({
            tanks: 1, measurements: 1, waterChanges: 1, stockEvents: 2
        });

        // Prüfe, dass die Daten wirklich da sind
        const tanks = await app.inject({ method: 'GET', url: '/api/tanks', headers });
        expect(tanks.json()).toHaveLength(1);
        const tankId = tanks.json()[0].id;

        const settings = await app.inject({
            method: 'GET', url: `/api/tanks/${tankId}/settings`, headers
        });
        expect(settings.json().wcIntervalDays).toBe(10);

        const measurements = await app.inject({
            method: 'GET', url: `/api/tanks/${tankId}/measurements`, headers
        });
        expect(measurements.json()).toHaveLength(1);
        expect(measurements.json()[0].temp).toBe(25);
    });

    it('importiert v1-Backup (Array von Messungen)', async () => {
        const headers = await authedHeaders();
        const v1 = [
            { date: '2026-04-25', temp: 25, ph: 7.0 },
            { date: '2026-04-26', temp: 25.2, ph: 7.1 }
        ];

        const r = await app.inject({
            method: 'POST', url: '/api/migration/import', headers, payload: v1
        });
        expect(r.statusCode).toBe(201);
        expect(r.json().summary.tanks).toBe(1);
        expect(r.json().summary.measurements).toBe(2);
    });
});

describe('Self-Service /api/me', () => {
    it('exportiert kompletten Datendump', async () => {
        const headers = await authedHeaders();
        await app.inject({
            method: 'POST', url: '/api/tanks', headers,
            payload: { name: 'Export-Becken', profile: 'freshwater' }
        });

        const r = await app.inject({ method: 'GET', url: '/api/me/export', headers });
        expect(r.statusCode).toBe(200);
        const dump = r.json();
        expect(dump.user.password_hash).toBeUndefined();
        expect(dump.tanks).toHaveLength(1);
        expect(dump.exportedAt).toBeTypeOf('string');
    });

    it('löscht Account vollständig (Cascade)', async () => {
        const headers = await authedHeaders();
        await app.inject({
            method: 'POST', url: '/api/tanks', headers,
            payload: { name: 'Goodbye', profile: 'freshwater' }
        });

        const del = await app.inject({ method: 'DELETE', url: '/api/me', headers });
        expect(del.statusCode).toBe(204);

        // /me sollte jetzt 401 liefern, weil User gelöscht
        const me = await app.inject({ method: 'GET', url: '/api/auth/me', headers });
        expect([401, 404, 500]).toContain(me.statusCode);
    });
});
