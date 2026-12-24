import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createDb } from '../src/db/client.js';
import { notificationLogs, plans, students } from '../src/db/schema.js';

// Independiente del cwd: se resuelve desde este archivo.
const migrationsDir = fileURLToPath(new URL('../drizzle', import.meta.url));

describe('base de datos', () => {
  let ctx: Awaited<ReturnType<typeof createDb>>;

  beforeEach(async () => {
    ctx = await createDb({ migrationsDir });
  });
  afterEach(async () => {
    await ctx.close();
  });

  async function seed() {
    const [plan] = await ctx.db
      .insert(plans)
      .values({ name: 'Mensual', price: 30000, durationDays: 30 })
      .returning();
    return plan!;
  }

  it('inserta un plan y una alumna y los lee', async () => {
    const plan = await seed();
    await ctx.db
      .insert(students)
      .values({ firstName: 'Ana', lastName: 'Pérez', dni: '30123456', planId: plan.id });
    const rows = await ctx.db.select().from(students);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ firstName: 'Ana', dni: '30123456', isActive: true, email: null });
    expect(plan).toMatchObject({ isActive: true, price: 30000 });
  });

  it('rechaza dos alumnas con el mismo DNI', async () => {
    const plan = await seed();
    const v = { firstName: 'Ana', lastName: 'Pérez', dni: '30123456', planId: plan.id };
    await ctx.db.insert(students).values(v);
    await expect(ctx.db.insert(students).values(v)).rejects.toThrow();
  });

  it('notificationLogs es idempotente por (studentId, type, endDate)', async () => {
    const plan = await seed();
    const [s] = await ctx.db
      .insert(students)
      .values({ firstName: 'Ana', lastName: 'Pérez', dni: '30123456', planId: plan.id })
      .returning();
    const log = { studentId: s!.id, type: 'vence_pronto', endDate: '2027-01-15', channel: 'email' };
    const first = await ctx.db.insert(notificationLogs).values(log).onConflictDoNothing().returning();
    const second = await ctx.db.insert(notificationLogs).values(log).onConflictDoNothing().returning();
    expect(first).toHaveLength(1);
    expect(second).toHaveLength(0);
  });
});
