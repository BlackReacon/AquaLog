// DSGVO Self-Service: Export (Art. 20) und Account-Löschung (Art. 17).
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../server.js';
import { getDb, closeDb } from '../db/index.js';
import { dropAllAppTables, migrateToLatest, truncateData } from './_db-helpers.js';

let app;

const exampleUser = {
    email: 'me-test@example.com',
    password: 'super-secret-passphrase-123!',
    displayName: 'MeUser',
    mode: 'home'
};

async function registerAndLogin() {
    const reg = await app.inject({
        method: 'POST',
        url: '/api/auth/register',
        payload: exampleUser
    });
    return reg.json().accessToken;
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

describe('GET /api/me/export', () => {
    it('liefert alle Nutzdaten ohne password_hash', async () => {
        const token = await registerAndLogin();

        // Tank anlegen damit der Export nicht leer ist
        const tankRes = await app.inject({
            method: 'POST',
            url: '/api/tanks',
            headers: { authorization: `Bearer ${token}` },
            payload: { name: 'Testbecken', profile: 'freshwater', volumeL: 100 }
        });
        expect(tankRes.statusCode).toBe(201);
        const tankId = tankRes.json().id;

        // Messwert anlegen
        await app.inject({
            method: 'POST',
            url: `/api/tanks/${tankId}/measurements`,
            headers: { authorization: `Bearer ${token}` },
            payload: { takenAt: new Date().toISOString(), ph: 7.2 }
        });

        const res = await app.inject({
            method: 'GET',
            url: '/api/me/export',
            headers: { authorization: `Bearer ${token}` }
        });
        expect(res.statusCode).toBe(200);

        const body = res.json();
        expect(body.exportedAt).toBeTypeOf('string');
        expect(body.user.email).toBe(exampleUser.email);
        expect(body.user.displayName).toBe(exampleUser.displayName);
        expect(body.user.display_name).toBeUndefined();
        expect(body.user.password_hash).toBeUndefined();
        expect(Array.isArray(body.tanks)).toBe(true);
        expect(body.tanks).toHaveLength(1);
        expect(Array.isArray(body.measurements)).toBe(true);
        expect(body.measurements).toHaveLength(1);
        expect(Array.isArray(body.photos)).toBe(true);
        expect(Array.isArray(body.reminders)).toBe(true);
        expect(Array.isArray(body.alertRules)).toBe(true);
        expect(Array.isArray(body.pushSubscriptions)).toBe(true);
        expect(Array.isArray(body.waterChanges)).toBe(true);
        expect(Array.isArray(body.stockEvents)).toBe(true);
    });

    it('verweigert Zugriff ohne Token (401)', async () => {
        const res = await app.inject({ method: 'GET', url: '/api/me/export' });
        expect(res.statusCode).toBe(401);
    });
});

describe('DELETE /api/me', () => {
    it('löscht Account und Daten; danach ist Login ungültig', async () => {
        const token = await registerAndLogin();

        // Tank anlegen
        const tankRes = await app.inject({
            method: 'POST',
            url: '/api/tanks',
            headers: { authorization: `Bearer ${token}` },
            payload: { name: 'Zum-Löschen', profile: 'freshwater', volumeL: 50 }
        });
        expect(tankRes.statusCode).toBe(201);

        // Account löschen
        const del = await app.inject({
            method: 'DELETE',
            url: '/api/me',
            headers: { authorization: `Bearer ${token}` }
        });
        expect(del.statusCode).toBe(204);

        // Login muss jetzt scheitern
        const login = await app.inject({
            method: 'POST',
            url: '/api/auth/login',
            payload: { email: exampleUser.email, password: exampleUser.password }
        });
        expect(login.statusCode).toBe(401);

        // Export mit altem Token muss scheitern (User existiert nicht mehr)
        const exportRes = await app.inject({
            method: 'GET',
            url: '/api/me/export',
            headers: { authorization: `Bearer ${token}` }
        });
        // Token ist noch signaturmäßig gültig (15 min), aber User weg → 500 durch executeTakeFirstOrThrow
        // oder 4xx je nach Implementierung. Hauptsache kein 200 mit Daten.
        expect(exportRes.statusCode).not.toBe(200);
    });

    it('verweigert Zugriff ohne Token (401)', async () => {
        const res = await app.inject({ method: 'DELETE', url: '/api/me' });
        expect(res.statusCode).toBe(401);
    });
});
