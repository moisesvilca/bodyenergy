import type { Plan, PlanInput } from '@bodyenergy/shared';
import { asc, eq } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { plans } from '../db/schema.js';

export async function listPlans(db: Db): Promise<Plan[]> {
  return db.select().from(plans).orderBy(asc(plans.name), asc(plans.id));
}

export async function createPlan(db: Db, input: PlanInput): Promise<Plan> {
  const [row] = await db.insert(plans).values(input).returning();
  return row!;
}

/** Devuelve null si el plan no existe. */
export async function updatePlan(db: Db, id: number, input: PlanInput): Promise<Plan | null> {
  const [row] = await db.update(plans).set(input).where(eq(plans.id, id)).returning();
  return row ?? null;
}
