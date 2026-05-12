import argon2 from 'argon2';
import { authSchemas } from '@aqualog/shared';
import {
    REFRESH_COOKIE,
    generateRefreshToken,
    hashRefreshToken,
    refreshTokenCookieOptions,
    refreshTokenExpiresAt
} from '../services/tokens.js';

const ARGON2_OPTS = {
    type: argon2.argon2id,
    memoryCost: 19456, // ~19 MiB (OWASP 2024 minimum)
    timeCost: 2,
    parallelism: 1
};

function publicUser(row) {
    return {
        id: Number(row.id),
        email: row.email,
        displayName: row.display_name,
        mode: row.mode,
        locale: row.locale,
        createdAt: row.created_at instanceof Date
            ? row.created_at.toISOString()
            : String(row.created_at)
    };
}

async function issueRefreshToken(fastify, userId) {
    const token = generateRefreshToken();
    const tokenHash = hashRefreshToken(token);
    const expiresAt = refreshTokenExpiresAt();

    await fastify.db
        .insertInto('refresh_tokens')
        .values({
            user_id: userId,
            token_hash: tokenHash,
            expires_at: expiresAt
        })
        .execute();

    return token;
}

async function revokeRefreshToken(fastify, tokenHash) {
    await fastify.db
        .updateTable('refresh_tokens')
        .set({ revoked_at: new Date() })
        .where('token_hash', '=', tokenHash)
        .where('revoked_at', 'is', null)
        .execute();
}

export default async function authRoutes(fastify) {
    fastify.post('/register', async (request, reply) => {
        const data = authSchemas.registerSchema.parse(request.body);

        const existing = await fastify.db
            .selectFrom('users')
            .select(['id'])
            .where('email', '=', data.email)
            .executeTakeFirst();

        if (existing) {
            return reply.code(409).send({
                error: 'Conflict',
                message: 'Diese E-Mail-Adresse ist bereits registriert.'
            });
        }

        const passwordHash = await argon2.hash(data.password, ARGON2_OPTS);

        const insert = await fastify.db
            .insertInto('users')
            .values({
                email: data.email,
                password_hash: passwordHash,
                display_name: data.displayName,
                mode: data.mode,
                locale: data.locale
            })
            .executeTakeFirst();

        const userId = Number(insert.insertId);
        const user = await fastify.db
            .selectFrom('users')
            .selectAll()
            .where('id', '=', userId)
            .executeTakeFirstOrThrow();

        const accessToken = await reply.jwtSign({ sub: userId, mode: user.mode });
        const refreshToken = await issueRefreshToken(fastify, userId);

        reply.setCookie(REFRESH_COOKIE, refreshToken, refreshTokenCookieOptions());
        return reply.code(201).send({
            accessToken,
            user: publicUser(user)
        });
    });

    fastify.post('/login', async (request, reply) => {
        const data = authSchemas.loginSchema.parse(request.body);

        const user = await fastify.db
            .selectFrom('users')
            .selectAll()
            .where('email', '=', data.email)
            .executeTakeFirst();

        // Konstantzeit-Verifikation – auch wenn User nicht existiert,
        // damit Email-Enumeration via Timing nicht möglich ist.
        const dummyHash = '$argon2id$v=19$m=19456,t=2,p=1$YWFhYWFhYWFhYWFhYWFhYQ$mF9I+E/2LkM3NbFqpTWgw3XZ8E1mYkqKzkxIjW7hPLk';
        const hash = user ? user.password_hash : dummyHash;
        const ok = await argon2.verify(hash, data.password);

        if (!user || !ok) {
            return reply.code(401).send({
                error: 'Unauthorized',
                message: 'E-Mail oder Passwort ungültig.'
            });
        }

        const accessToken = await reply.jwtSign({ sub: Number(user.id), mode: user.mode });
        const refreshToken = await issueRefreshToken(fastify, Number(user.id));

        reply.setCookie(REFRESH_COOKIE, refreshToken, refreshTokenCookieOptions());
        return { accessToken, user: publicUser(user) };
    });

    fastify.post('/refresh', async (request, reply) => {
        const raw = request.cookies?.[REFRESH_COOKIE];
        if (!raw) return reply.code(401).send({ error: 'Unauthorized', message: 'Kein Refresh-Token.' });

        const unsigned = request.unsignCookie(raw);
        if (!unsigned.valid) {
            return reply.code(401).send({ error: 'Unauthorized', message: 'Refresh-Token ungültig.' });
        }
        const tokenHash = hashRefreshToken(unsigned.value);

        const row = await fastify.db
            .selectFrom('refresh_tokens')
            .innerJoin('users', 'users.id', 'refresh_tokens.user_id')
            .select([
                'refresh_tokens.id as rt_id',
                'refresh_tokens.expires_at',
                'refresh_tokens.revoked_at',
                'users.id as user_id',
                'users.mode'
            ])
            .where('refresh_tokens.token_hash', '=', tokenHash)
            .executeTakeFirst();

        if (!row || row.revoked_at || new Date(row.expires_at) < new Date()) {
            return reply.code(401).send({ error: 'Unauthorized', message: 'Refresh-Token abgelaufen.' });
        }

        // Rotation: alten Token sperren, neuen ausgeben
        await revokeRefreshToken(fastify, tokenHash);
        const newToken = await issueRefreshToken(fastify, Number(row.user_id));
        const accessToken = await reply.jwtSign({ sub: Number(row.user_id), mode: row.mode });

        reply.setCookie(REFRESH_COOKIE, newToken, refreshTokenCookieOptions());
        return { accessToken };
    });

    fastify.post('/logout', async (request, reply) => {
        const raw = request.cookies?.[REFRESH_COOKIE];
        if (raw) {
            const unsigned = request.unsignCookie(raw);
            if (unsigned.valid) {
                await revokeRefreshToken(fastify, hashRefreshToken(unsigned.value));
            }
        }
        reply.clearCookie(REFRESH_COOKIE, { path: '/api/auth' });
        return reply.code(204).send();
    });

    fastify.get('/me', { onRequest: [fastify.authenticate] }, async (request) => {
        const user = await fastify.db
            .selectFrom('users')
            .selectAll()
            .where('id', '=', Number(request.user.sub))
            .executeTakeFirstOrThrow();
        return publicUser(user);
    });
}
