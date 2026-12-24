import {
  alumnaInputSchema,
  estadoSchema,
  pagoEstadoSchema,
  pagoManualRequestSchema,
  planInputSchema,
  type Alumna,
  type PagoManualResponse,
  type PagosResponse,
  type Plan,
  type ResumenResponse,
} from '@bodyenergy/shared';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { Db } from '../db/client.js';
import { HttpError } from '../errors.js';
import type { Clock, OwnerNotifier } from '../integrations/types.js';
import { registerManualPayment } from '../services/payments.js';
import { createPlan, listPlans, updatePlan } from '../services/plans.js';
import { buildResumen, listPayments } from '../services/reports.js';
import { createStudent, listStudents, updateStudent } from '../services/students.js';

const idSchema = z.object({ id: z.coerce.number().int().positive() });
const filtrosSchema = z.object({
  estado: estadoSchema.optional(),
  q: z.string().optional(),
  incluirInactivas: z.string().optional(),
});

const pagosQuerySchema = z.object({
  mes: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Mes inválido').optional(),
  estado: pagoEstadoSchema.optional(),
});

export async function adminRoutes(
  api: FastifyInstance,
  deps: { db: Db; clock: Clock; owner: OwnerNotifier; timezone: string },
): Promise<void> {
  const { db, clock, owner, timezone } = deps;
  const guard = { preHandler: api.requireAdmin };

  api.get('/admin/planes', guard, async (): Promise<Plan[]> => listPlans(db));

  api.post('/admin/planes', guard, async (req, reply): Promise<Plan> => {
    const plan = await createPlan(db, planInputSchema.parse(req.body));
    return reply.status(201).send(plan);
  });

  api.put('/admin/planes/:id', guard, async (req): Promise<Plan> => {
    const { id } = idSchema.parse(req.params);
    const plan = await updatePlan(db, id, planInputSchema.parse(req.body));
    if (!plan) throw new HttpError(404, 'Plan inexistente');
    return plan;
  });

  api.get('/admin/alumnas', guard, async (req): Promise<Alumna[]> => {
    const f = filtrosSchema.parse(req.query);
    return listStudents(db, clock.today(), {
      estado: f.estado,
      q: f.q,
      incluirInactivas: f.incluirInactivas === '1',
    });
  });

  api.post('/admin/alumnas', guard, async (req, reply): Promise<Alumna> => {
    const alumna = await createStudent(db, alumnaInputSchema.parse(req.body), clock.today());
    return reply.status(201).send(alumna);
  });

  api.put('/admin/alumnas/:id', guard, async (req): Promise<Alumna> => {
    const { id } = idSchema.parse(req.params);
    return updateStudent(db, id, alumnaInputSchema.parse(req.body), clock.today());
  });

  api.post('/admin/pagos/manual', guard, async (req): Promise<PagoManualResponse> => {
    const { studentId, method } = pagoManualRequestSchema.parse(req.body);
    return registerManualPayment(db, clock, studentId, method);
  });

  api.get('/admin/pagos', guard, async (req): Promise<PagosResponse> => {
    const q = pagosQuerySchema.parse(req.query);
    return listPayments(db, timezone, { mes: q.mes ?? clock.today().slice(0, 7), estado: q.estado });
  });

  api.get('/admin/resumen', guard, async (): Promise<ResumenResponse> =>
    buildResumen(db, timezone, clock.today()),
  );

  api.post('/admin/telegram/prueba', guard, async (req) => {
    try {
      await owner.send('✅ Body Energy: los avisos de pagos llegan a este chat.');
    } catch (err) {
      req.log.error({ err }, 'Falló la prueba de Telegram');
      throw new HttpError(502, 'No se pudo enviar el mensaje de Telegram');
    }
    return { ok: true };
  });
}
