import { z } from 'zod';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { ensureTankOwner } from '../services/ownership.js';
import {
    processAndStore, deleteAsset, newAssetId, absolutePath
} from '../services/image-pipeline.js';
import { config } from '../config.js';

const ALLOWED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']);
const VARIANT = ['thumb', 'display', 'original'];

const querySchema = z.object({
    type: z.enum(['measurement','wc','stock','algae','general','animal','brood']).optional(),
    limit: z.coerce.number().int().min(1).max(200).default(60),
    offset: z.coerce.number().int().nonnegative().default(0)
});

function publicPhoto(row) {
    return {
        id: Number(row.id),
        tankId: Number(row.tank_id),
        relatedType: row.related_type,
        relatedId: row.related_id !== null ? Number(row.related_id) : null,
        takenAt: row.taken_at instanceof Date ? row.taken_at.toISOString() : String(row.taken_at),
        width: row.width,
        height: row.height,
        mime: row.mime,
        bytes: row.original_bytes,
        caption: row.caption ?? null,
        tags: parseTags(row.tags),
        urls: {
            thumb:    `/api/photos/${row.id}/thumb`,
            display:  `/api/photos/${row.id}/display`,
            original: `/api/photos/${row.id}/original`
        },
        createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at)
    };
}

function parseTags(raw) {
    if (raw == null) return [];
    if (Array.isArray(raw)) return raw;
    try {
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
}

async function loadOwned(fastify, photoId, userId) {
    const row = await fastify.db
        .selectFrom('photos')
        .innerJoin('tanks', 'tanks.id', 'photos.tank_id')
        .selectAll('photos')
        .where('photos.id', '=', Number(photoId))
        .where('tanks.owner_user_id', '=', Number(userId))
        .where('tanks.archived_at', 'is', null)
        .executeTakeFirst();
    if (!row) {
        const err = new Error('Foto nicht gefunden oder kein Zugriff.');
        err.statusCode = 404;
        err.name = 'NotFound';
        throw err;
    }
    return row;
}

export async function nested(fastify) {
    fastify.addHook('onRequest', fastify.authenticate);

    // ── Liste pro Tank ──
    fastify.get('/:tankId/photos', async (request) => {
        await ensureTankOwner(fastify.db, request.params.tankId, request.user.sub);
        const q = querySchema.parse(request.query);

        let query = fastify.db
            .selectFrom('photos')
            .selectAll()
            .where('tank_id', '=', Number(request.params.tankId));
        if (q.type) query = query.where('related_type', '=', q.type);

        const rows = await query
            .orderBy('taken_at', 'desc')
            .limit(q.limit)
            .offset(q.offset)
            .execute();
        return rows.map(publicPhoto);
    });
}

export async function flat(fastify) {
    fastify.addHook('onRequest', fastify.authenticate);

    // ── Upload ──
    // Multipart-Form mit Feldern:
    //   file:        binary
    //   tankId:      Pflicht
    //   relatedType: optional, Default 'general'
    //   relatedId:   optional
    //   caption:     optional
    //   tags:        optional (JSON-Array oder kommasepariert)
    //   takenAt:     optional ISO-String
    fastify.post('/', {
        config: { rateLimit: { max: 30, timeWindow: '1 minute' } }
    }, async (request, reply) => {
        if (!request.isMultipart()) {
            return reply.code(415).send({ error: 'UnsupportedMediaType', message: 'multipart/form-data erforderlich.' });
        }

        const userId = Number(request.user.sub);
        let buffer = null;
        let mime = null;
        const fields = {};

        const parts = request.parts({ limits: { fileSize: config.PHOTOS_MAX_BYTES } });
        for await (const part of parts) {
            if (part.type === 'file') {
                if (buffer) continue; // nur erstes File akzeptieren
                if (!ALLOWED_MIME.has(part.mimetype)) {
                    return reply.code(415).send({
                        error: 'UnsupportedMediaType',
                        message: `Mime ${part.mimetype} nicht unterstützt. Erlaubt: jpeg, png, webp, heic.`
                    });
                }
                mime = part.mimetype;
                try {
                    buffer = await part.toBuffer();
                } catch (err) {
                    if (err.code === 'FST_FILES_LIMIT' || err.code === 'FST_REQ_FILE_TOO_LARGE') {
                        return reply.code(413).send({
                            error: 'PayloadTooLarge',
                            message: `Datei zu groß (max ${Math.round(config.PHOTOS_MAX_BYTES / 1024 / 1024)} MiB).`
                        });
                    }
                    throw err;
                }
            } else {
                fields[part.fieldname] = part.value;
            }
        }

        if (!buffer) {
            return reply.code(400).send({ error: 'BadRequest', message: 'Keine Bild-Datei in der Anfrage.' });
        }
        if (!fields.tankId) {
            return reply.code(400).send({ error: 'BadRequest', message: 'tankId ist erforderlich.' });
        }
        await ensureTankOwner(fastify.db, fields.tankId, userId);

        // Tags parsen: JSON-Array oder kommasepariert
        let tags = [];
        if (fields.tags) {
            try {
                const parsed = JSON.parse(fields.tags);
                if (Array.isArray(parsed)) tags = parsed.map(String).slice(0, 20);
            } catch {
                tags = String(fields.tags).split(',').map(s => s.trim()).filter(Boolean).slice(0, 20);
            }
        }

        const relatedType = ['measurement','wc','stock','algae','general','animal','brood']
            .includes(fields.relatedType) ? fields.relatedType : 'general';

        const assetId = newAssetId();
        let stored;
        try {
            stored = await processAndStore({ buffer, userId, assetId });
        } catch (err) {
            request.log.error({ err }, 'Image-Pipeline fehlgeschlagen');
            return reply.code(400).send({
                error: 'BadRequest',
                message: 'Bild konnte nicht verarbeitet werden – ist es ein gültiges Bild?'
            });
        }

        const insert = await fastify.db
            .insertInto('photos')
            .values({
                tank_id: Number(fields.tankId),
                uploaded_by_user_id: userId,
                related_type: relatedType,
                related_id: fields.relatedId ? Number(fields.relatedId) : null,
                taken_at: fields.takenAt ? new Date(fields.takenAt) : new Date(),
                original_path: stored.original_path,
                display_path: stored.display_path,
                thumb_path: stored.thumb_path,
                mime: stored.mime,
                original_bytes: stored.original_bytes,
                width: stored.width,
                height: stored.height,
                tags: JSON.stringify(tags),
                caption: fields.caption ? String(fields.caption).slice(0, 500) : null
            })
            .executeTakeFirst();

        const id = Number(insert.insertId);
        const created = await fastify.db
            .selectFrom('photos').selectAll()
            .where('id', '=', id)
            .executeTakeFirstOrThrow();

        return reply.code(201).send(publicPhoto(created));
    });

    // ── Detail-Metadaten ──
    fastify.get('/:id', async (request) => {
        const row = await loadOwned(fastify, request.params.id, request.user.sub);
        return publicPhoto(row);
    });

    // ── Datei-Stream je Variante ──
    fastify.get('/:id/:variant', async (request, reply) => {
        const variant = request.params.variant;
        if (!VARIANT.includes(variant)) {
            return reply.code(404).send({ error: 'NotFound', message: 'Unbekannte Variante.' });
        }
        const row = await loadOwned(fastify, request.params.id, request.user.sub);
        const path = absolutePath(row[`${variant}_path`]);
        try {
            const fileStat = await stat(path);
            reply.header('Content-Type', row.mime || 'image/webp');
            reply.header('Content-Length', fileStat.size);
            reply.header('Cache-Control', 'private, max-age=86400');
            return reply.send(createReadStream(path));
        } catch {
            return reply.code(410).send({ error: 'Gone', message: 'Datei nicht mehr verfügbar.' });
        }
    });

    // ── Patch (caption, tags, relatedType/Id) ──
    fastify.patch('/:id', async (request) => {
        const row = await loadOwned(fastify, request.params.id, request.user.sub);
        const body = z.object({
            caption: z.string().max(500).nullable().optional(),
            tags: z.array(z.string().max(40)).max(20).optional(),
            relatedType: z.enum(['measurement','wc','stock','algae','general','animal','brood']).optional(),
            relatedId: z.number().int().positive().nullable().optional()
        }).parse(request.body);

        const update = {};
        if (body.caption !== undefined) update.caption = body.caption;
        if (body.tags !== undefined) update.tags = JSON.stringify(body.tags);
        if (body.relatedType !== undefined) update.related_type = body.relatedType;
        if (body.relatedId !== undefined) update.related_id = body.relatedId;

        if (Object.keys(update).length > 0) {
            await fastify.db.updateTable('photos').set(update)
                .where('id', '=', Number(row.id)).execute();
        }
        const updated = await fastify.db.selectFrom('photos').selectAll()
            .where('id', '=', Number(row.id)).executeTakeFirstOrThrow();
        return publicPhoto(updated);
    });

    // ── Delete ──
    fastify.delete('/:id', async (request, reply) => {
        const row = await loadOwned(fastify, request.params.id, request.user.sub);
        // Asset-ID aus Pfad rekonstruieren: <userId>/<assetId>/original.webp
        const assetId = row.original_path.split(/[\/\\]/).slice(-2, -1)[0];
        await fastify.db.deleteFrom('photos').where('id', '=', Number(row.id)).execute();
        try {
            await deleteAsset({ userId: row.uploaded_by_user_id, assetId });
        } catch (err) {
            request.log.warn({ err, photoId: row.id }, 'Storage-Cleanup fehlgeschlagen (DB war erfolgreich)');
        }
        return reply.code(204).send();
    });
}
