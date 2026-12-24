import type { FastifyError, FastifyInstance } from 'fastify';
import { ZodError } from 'zod';

export class HttpError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
  }
}

/** Convierte cualquier error en la respuesta `{ error }` del contrato. */
export function registerErrorHandler(app: FastifyInstance): void {
  app.setErrorHandler((err: FastifyError | Error, req, reply) => {
    if (err instanceof HttpError) {
      return reply.status(err.status).send({ error: err.message });
    }
    if (err instanceof ZodError) {
      return reply.status(400).send({ error: 'Datos inválidos' });
    }
    const e = err as FastifyError;
    if (e.statusCode === 429) {
      return reply.status(429).send({ error: 'Demasiados intentos. Esperá un minuto.' });
    }
    // Errores 4xx propios de Fastify (JSON mal formado, cuerpo muy grande, etc.).
    if (e.statusCode && e.statusCode >= 400 && e.statusCode < 500) {
      return reply.status(400).send({ error: 'Datos inválidos' });
    }
    req.log.error(err);
    return reply.status(500).send({ error: 'Error interno' });
  });
}
