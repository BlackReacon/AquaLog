import fp from 'fastify-plugin';
import { ZodError } from 'zod';

async function errorPlugin(fastify) {
    fastify.setErrorHandler((error, request, reply) => {
        // Zod-Validation-Errors (manuell mit .parse() aufgerufen)
        if (error instanceof ZodError) {
            return reply.code(400).send({
                error: 'ValidationError',
                issues: error.issues.map(i => ({
                    path: i.path.join('.'),
                    message: i.message,
                    code: i.code
                }))
            });
        }

        // Fastify-eigene Validation-Errors
        if (error.validation) {
            return reply.code(400).send({
                error: 'ValidationError',
                message: error.message,
                issues: error.validation
            });
        }

        // HTTP-Errors (z.B. via @fastify/sensible httpErrors.notFound())
        if (error.statusCode && error.statusCode >= 400 && error.statusCode < 500) {
            return reply.code(error.statusCode).send({
                error: error.name || 'ClientError',
                message: error.message
            });
        }

        // 5xx → loggen, generische Antwort
        request.log.error({ err: error }, 'Unhandled error');
        return reply.code(500).send({
            error: 'InternalServerError',
            message: 'Ein unerwarteter Fehler ist aufgetreten.'
        });
    });
}

export default fp(errorPlugin, { name: 'error' });
