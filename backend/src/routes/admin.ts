import { alumnaInputSchema, estadoSchema, planInputSchema, type Alumna, type Plan } from '@bodyenergy/shared';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { Db } from '../db/client.js';
import { HttpError } from '../errors.js';
import type { Clock } from '../integrations/types.js';
import { createPlan, listPlans, updatePlan } from '../services/plans.js';
import { createStudent, listStudents, updateStudent } from '../services/students.js';

const idSchema = z.object({ id: z.coerce.number().int().positive() });
const filtrosSchema = z.object({
  estado: estadoSchema.optional(),
  q: z.string().optional(),
  incluirInactivas: z.string().optional(),
});

export async function adminRoutes(api: FastifyInstance, deps: { db: Db; clock: Clock }): Promise<void> {
  const { db, clock } = deps;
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
}
