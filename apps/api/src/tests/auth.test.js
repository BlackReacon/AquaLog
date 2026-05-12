// Vollständiger Auth-Flow gegen eine echte MariaDB. Erwartet eine
// laufende lokale DB (z.B. `docker compose up -d db`). DB_NAME wird
// in src/tests/setup.js via vitest setupFiles auf aqualog_test gesetzt.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../server.js';
import { getDb, closeDb } from '../db/index.js';
import { dropAllAppTables, migrateToLatest, truncateData } from './_db-helpers.js';

let app;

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

const exampleUser = {
    email: 'daria@example.com',
    password: 'super-secret-passphrase-123!',
    displayName: 'Daria',
    mode: 'home'
};

describe('POST /api/auth/register', () => {
    it('registriert einen neuen User und liefert AccessToken + Refresh-Cookie', async () => {
        const res = await app.inject({
            method: 'POST',
            url: '/api/auth/register',
            payload: exampleUser
        });
        expect(res.statusCode).toBe(201);
        const body = res.json();
        expect(body.accessToken).toBeTypeOf('string');
        expect(body.user.email).toBe(exampleUser.email);
        expect(body.user.displayName).toBe('Daria');
        expect(body.user.id).toBeGreaterThan(0);
        expect(res.cookies.find(c => c.name === 'aqualog_rt')).toBeTruthy();
    });

    it('lehnt zu kurzes Passwort ab (Zod-Validation)', async () => {
        const res = await app.inject({
            method: 'POST',
            url: '/api/auth/register',
            payload: { ...exampleUser, password: 'short' }
        });
        expect(res.statusCode).toBe(400);
        expect(res.json().error).toBe('ValidationError');
    });

    it('verhindert doppelte E-Mail (409)', async () => {
        await app.inject({ method: 'POST', url: '/api/auth/register', payload: exampleUser });
        const res = await app.inject({ method: 'POST', url: '/api/auth/register', payload: exampleUser });
        expect(res.statusCode).toBe(409);
    });
});

describe('POST /api/auth/login', () => {
    beforeEach(async () => {
        await app.inject({ method: 'POST', url: '/api/auth/register', payload: exampleUser });
    });

    it('loggt mit korrekten Credentials ein', async () => {
        const res = await app.inject({
            method: 'POST',
            url: '/api/auth/login',
            payload: { email: exampleUser.email, password: exampleUser.password }
        });
        expect(res.statusCode).toBe(200);
        expect(res.json().accessToken).toBeTypeOf('string');
    });

    it('lehnt falsches Passwort ab (401)', async () => {
        const res = await app.inject({
            method: 'POST',
            url: '/api/auth/login',
            payload: { email: exampleUser.email, password: 'wrong-passphrase-here' }
        });
        expect(res.statusCode).toBe(401);
    });

    it('lehnt unbekannte E-Mail ab (401, gleicher Status wie falsches PW)', async () => {
        const res = await app.inject({
            method: 'POST',
            url: '/api/auth/login',
            payload: { email: 'ghost@example.com', password: 'whatever-nope-1234' }
        });
        expect(res.statusCode).toBe(401);
    });
});

describe('GET /api/auth/me', () => {
    let token;
    beforeEach(async () => {
        const reg = await app.inject({ method: 'POST', url: '/api/auth/register', payload: exampleUser });
        token = reg.json().accessToken;
    });

    it('liefert den aktuellen User bei gültigem Token', async () => {
        const res = await app.inject({
            method: 'GET',
            url: '/api/auth/me',
            headers: { authorization: `Bearer ${token}` }
        });
        expect(res.statusCode).toBe(200);
        expect(res.json().email).toBe(exampleUser.email);
    });

    it('lehnt ohne Token ab (401)', async () => {
        const res = await app.inject({ method: 'GET', url: '/api/auth/me' });
        expect(res.statusCode).toBe(401);
    });
});

describe('Refresh-Flow', () => {
    it('rotiert das Refresh-Token und liefert neuen AccessToken', async () => {
        const reg = await app.inject({
            method: 'POST',
            url: '/api/auth/register',
            payload: exampleUser
        });
        const cookie = reg.cookies.find(c => c.name === 'aqualog_rt');

        const refresh = await app.inject({
            method: 'POST',
            url: '/api/auth/refresh',
            cookies: { aqualog_rt: cookie.value }
        });
        expect(refresh.statusCode).toBe(200);
        expect(refresh.json().accessToken).toBeTypeOf('string');

        const newCookie = refresh.cookies.find(c => c.name === 'aqualog_rt');
        expect(newCookie?.value).toBeTruthy();
        expect(newCookie.value).not.toBe(cookie.value);

        // Alter Token darf nicht mehr funktionieren
        const replay = await app.inject({
            method: 'POST',
            url: '/api/auth/refresh',
            cookies: { aqualog_rt: cookie.value }
        });
        expect(replay.statusCode).toBe(401);
    });

    it('Logout sperrt das Refresh-Token', async () => {
        const reg = await app.inject({
            method: 'POST',
            url: '/api/auth/register',
            payload: exampleUser
        });
        const cookie = reg.cookies.find(c => c.name === 'aqualog_rt');

        const out = await app.inject({
            method: 'POST',
            url: '/api/auth/logout',
            cookies: { aqualog_rt: cookie.value }
        });
        expect(out.statusCode).toBe(204);

        const after = await app.inject({
            method: 'POST',
            url: '/api/auth/refresh',
            cookies: { aqualog_rt: cookie.value }
        });
        expect(after.statusCode).toBe(401);
    });
});
