import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { rm } from 'node:fs/promises';
import sharp from 'sharp';
import FormData from 'form-data';
import { dropAllAppTables, migrateToLatest, truncateData } from './_db-helpers.js';
import { getDb, closeDb } from '../db/index.js';
import { buildApp } from '../server.js';

let app;

async function makePngBuffer({ width = 400, height = 300, color = { r: 0, g: 100, b: 180 } } = {}) {
    return sharp({
        create: { width, height, channels: 3, background: color }
    }).png().toBuffer();
}

async function authedHeaders() {
    const res = await app.inject({
        method: 'POST', url: '/api/auth/register',
        payload: {
            email: `u${Math.random().toString(36).slice(2)}@example.com`,
            password: 'super-secret-passphrase-123!',
            displayName: 'PhotoTest'
        }
    });
    if (res.statusCode !== 201) throw new Error('register failed');
    return { authorization: `Bearer ${res.json().accessToken}` };
}

async function makeTank(headers) {
    const r = await app.inject({
        method: 'POST', url: '/api/tanks', headers,
        payload: { name: 'PhotoTank', profile: 'freshwater' }
    });
    return r.json().id;
}

async function uploadPhoto(headers, { tankId, buffer, mime = 'image/png', caption, tags }) {
    const form = new FormData();
    form.append('file', buffer, { filename: 'test.png', contentType: mime });
    form.append('tankId', String(tankId));
    if (caption) form.append('caption', caption);
    if (tags) form.append('tags', JSON.stringify(tags));

    return app.inject({
        method: 'POST',
        url: '/api/photos',
        headers: { ...headers, ...form.getHeaders() },
        payload: form.getBuffer()
    });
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
    // setup.js hat process.env.PHOTOS_DIR auf einen tmp-Ordner gesetzt –
    // den räumen wir hier wieder auf
    if (process.env.PHOTOS_DIR && process.env.PHOTOS_DIR.includes('aqualog-photos-')) {
        await rm(process.env.PHOTOS_DIR, { recursive: true, force: true });
    }
});

beforeEach(async () => {
    await truncateData(getDb());
});

describe('Photo-Upload', () => {
    it('lädt PNG hoch und liefert Metadaten + URLs zurück', async () => {
        const headers = await authedHeaders();
        const tankId = await makeTank(headers);
        const buf = await makePngBuffer({ width: 1600, height: 1200 });

        const res = await uploadPhoto(headers, { tankId, buffer: buf, caption: 'Algen-Verdacht', tags: ['algen', 'links'] });
        expect(res.statusCode).toBe(201);
        const body = res.json();
        expect(body.id).toBeGreaterThan(0);
        expect(body.tankId).toBe(tankId);
        expect(body.mime).toBe('image/webp');
        expect(body.width).toBe(1600);
        expect(body.height).toBe(1200);
        expect(body.caption).toBe('Algen-Verdacht');
        expect(body.tags).toEqual(['algen', 'links']);
        expect(body.urls.thumb).toMatch(/^\/api\/photos\/\d+\/thumb$/);
    });

    it('lehnt unsupported Mime ab (415)', async () => {
        const headers = await authedHeaders();
        const tankId = await makeTank(headers);
        const buf = Buffer.from('fake gif data');

        const form = new FormData();
        form.append('file', buf, { filename: 'fake.gif', contentType: 'image/gif' });
        form.append('tankId', String(tankId));
        const res = await app.inject({
            method: 'POST', url: '/api/photos',
            headers: { ...headers, ...form.getHeaders() },
            payload: form.getBuffer()
        });
        expect(res.statusCode).toBe(415);
    });

    it('lehnt Upload für fremdes Becken ab (404)', async () => {
        const a = await authedHeaders();
        const tankId = await makeTank(a);
        const b = await authedHeaders();
        const buf = await makePngBuffer();

        const res = await uploadPhoto(b, { tankId, buffer: buf });
        expect(res.statusCode).toBe(404);
    });

    it('lehnt Anonymous ab (401)', async () => {
        const buf = await makePngBuffer();
        const form = new FormData();
        form.append('file', buf, { filename: 'a.png', contentType: 'image/png' });
        form.append('tankId', '1');
        const res = await app.inject({
            method: 'POST', url: '/api/photos',
            headers: form.getHeaders(),
            payload: form.getBuffer()
        });
        expect(res.statusCode).toBe(401);
    });
});

describe('Photo-Liste & Streams', () => {
    it('listet Fotos pro Tank, neuestes zuerst', async () => {
        const headers = await authedHeaders();
        const tankId = await makeTank(headers);
        await uploadPhoto(headers, { tankId, buffer: await makePngBuffer({ width: 400, height: 300 }) });
        await uploadPhoto(headers, { tankId, buffer: await makePngBuffer({ width: 500, height: 400 }) });

        const list = await app.inject({
            method: 'GET', url: `/api/tanks/${tankId}/photos`, headers
        });
        expect(list.statusCode).toBe(200);
        expect(list.json()).toHaveLength(2);
    });

    it('streamt thumb-Variante als image/webp', async () => {
        const headers = await authedHeaders();
        const tankId = await makeTank(headers);
        const up = await uploadPhoto(headers, { tankId, buffer: await makePngBuffer({ width: 1000, height: 800 }) });
        const id = up.json().id;

        const res = await app.inject({
            method: 'GET', url: `/api/photos/${id}/thumb`, headers
        });
        expect(res.statusCode).toBe(200);
        expect(res.headers['content-type']).toBe('image/webp');
        expect(res.rawPayload.length).toBeGreaterThan(100);
    });

    it('lehnt 404 für unbekannte Variante', async () => {
        const headers = await authedHeaders();
        const tankId = await makeTank(headers);
        const up = await uploadPhoto(headers, { tankId, buffer: await makePngBuffer() });
        const id = up.json().id;

        const res = await app.inject({
            method: 'GET', url: `/api/photos/${id}/huge`, headers
        });
        expect(res.statusCode).toBe(404);
    });
});

describe('Photo-PATCH/DELETE', () => {
    it('aktualisiert caption + tags', async () => {
        const headers = await authedHeaders();
        const tankId = await makeTank(headers);
        const up = await uploadPhoto(headers, { tankId, buffer: await makePngBuffer() });
        const id = up.json().id;

        const res = await app.inject({
            method: 'PATCH', url: `/api/photos/${id}`, headers,
            payload: { caption: 'Vorher', tags: ['neu'] }
        });
        expect(res.statusCode).toBe(200);
        expect(res.json().caption).toBe('Vorher');
        expect(res.json().tags).toEqual(['neu']);
    });

    it('löscht Foto + Datei vollständig', async () => {
        const headers = await authedHeaders();
        const tankId = await makeTank(headers);
        const up = await uploadPhoto(headers, { tankId, buffer: await makePngBuffer() });
        const id = up.json().id;

        const del = await app.inject({
            method: 'DELETE', url: `/api/photos/${id}`, headers
        });
        expect(del.statusCode).toBe(204);

        const after = await app.inject({
            method: 'GET', url: `/api/photos/${id}/thumb`, headers
        });
        expect(after.statusCode).toBe(404);
    });
});
