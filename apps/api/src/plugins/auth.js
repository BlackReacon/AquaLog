import fp from 'fastify-plugin';
import jwtPlugin from '@fastify/jwt';
import cookiePlugin from '@fastify/cookie';
import { config } from '../config.js';

async function authPlugin(fastify) {
    await fastify.register(cookiePlugin, {
        secret: config.COOKIE_SECRET,
        hook: 'onRequest'
    });

    await fastify.register(jwtPlugin, {
        secret: config.JWT_SECRET,
        sign: { expiresIn: config.JWT_ACCESS_TTL }
    });

    // Decorator für geschützte Routen
    fastify.decorate('authenticate', async function (request, reply) {
        try {
            await request.jwtVerify();
        } catch {
            return reply.code(401).send({
                error: 'Unauthorized',
                message: 'Gültiger Access-Token erforderlich.'
            });
        }
    });
}

export default fp(authPlugin, { name: 'auth' });
