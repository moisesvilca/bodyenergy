import {
  iniciarPagoRequestSchema,
  membresiaRequestSchema,
  type IniciarPagoResponse,
  type MembresiaResponse,
} from '@bodyenergy/shared';
import type { FastifyInstance } from 'fastify';
import type { Db } from '../db/client.js';
import { normalizeDni } from '../domain/dni.js';
import { membershipStatus } from '../domain/membership.js';
import { HttpError } from '../errors.js';
import type { Clock, MercadoPagoGateway } from '../integrations/types.js';
import { startPayment, type Logger } from '../services/payments.js';
import { findActiveStudentByDni } from '../services/students.js';

export async function publicRoutes(
  api: FastifyInstance,
  deps: { db: Db; clock: Clock; mp: MercadoPagoGateway; log?: Logger },
): Promise<void> {
  api.post(
    '/public/membresia',
    { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } },
    async (req): Promise<MembresiaResponse> => {
      const { documento } = membresiaRequestSchema.parse(req.body);
      const dni = normalizeDni(documento);
      if (dni === null) throw new HttpError(400, 'DNI inválido');
      const found = await findActiveStudentByDni(deps.db, dni);
      if (!found) throw new HttpError(404, 'No encontramos ese DNI');
      const endDate = found.membership?.endDate ?? null;
      // Solo datos públicos: nombre de pila, plan, precio, vencimiento y estado.
      return {
        firstName: found.student.firstName.trim().split(' ')[0]!,
        planName: found.plan.name,
        price: found.plan.price,
        endDate,
        estado: membershipStatus(endDate, deps.clock.today()),
      };
    },
  );

  api.post(
    '/pagos/iniciar',
    { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } },
    async (req): Promise<IniciarPagoResponse> => {
      // Zod descarta las claves desconocidas (por ejemplo `planId`).
      const { documento } = iniciarPagoRequestSchema.parse(req.body);
      return startPayment(deps, documento);
    },
  );
}
