import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { memberships, plans, students } from '../src/db/schema.js';
import { createTestContext } from './helpers.js';

describe('POST /api/public/membresia', () => {
  let ctx: Awaited<ReturnType<typeof createTestContext>>;

  beforeEach(async () => {
    ctx = await createTestContext();
  });
  afterEach(async () => {
    await ctx.close();
  });

  async function seed(opts: { isActive?: boolean; dni?: string } = {}) {
    const [plan] = await ctx.db
      .insert(plans)
      .values({ name: 'Mensual', price: 25000, durationDays: 30 })
      .returning();
    const [alumna] = await ctx.db
      .insert(students)
      .values({
        firstName: 'María José',
        lastName: 'Gómez',
        dni: opts.dni ?? '30123456',
        planId: plan!.id,
        isActive: opts.isActive ?? true,
      })
      .returning();
    await ctx.db
      .insert(memberships)
      .values({ studentId: alumna!.id, planId: plan!.id, startDate: '2026-12-14', endDate: '2027-01-13' });
    return { plan: plan!, alumna: alumna! };
  }

  const consultar = (documento: string) =>
    ctx.app.inject({ method: 'POST', url: '/api/public/membresia', payload: { documento } });

  it('devuelve exactamente los datos públicos de la alumna', async () => {
    await seed();
    const res = await consultar('30.123.456');
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({
      firstName: 'María',
      planName: 'Mensual',
      price: 25000,
      endDate: '2027-01-13',
      estado: 'por_vencer',
    });
  });

  it('encuentra el DNI con espacios alrededor', async () => {
    await seed();
    expect((await consultar(' 30123456 ')).statusCode).toBe(200);
  });

  it('usa el plan actual de la alumna y no el de la membresía', async () => {
    const { alumna } = await seed();
    const [otro] = await ctx.db
      .insert(plans)
      .values({ name: 'Trimestral', price: 60000, durationDays: 90 })
      .returning();
    await ctx.db.update(students).set({ planId: otro!.id }).where(eq(students.id, alumna.id));
    const body = (await consultar('30123456')).json();
    expect(body).toMatchObject({ planName: 'Trimestral', price: 60000, endDate: '2027-01-13' });
  });

  it('sin membresía: endDate null y estado sin_membresia', async () => {
    const [plan] = await ctx.db.insert(plans).values({ name: 'Mensual', price: 25000, durationDays: 30 }).returning();
    await ctx.db.insert(students).values({ firstName: 'Ana', lastName: 'Paz', dni: '28111222', planId: plan!.id });
    const res = await consultar('28111222');
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({
      firstName: 'Ana',
      planName: 'Mensual',
      price: 25000,
      endDate: null,
      estado: 'sin_membresia',
    });
  });

  it('DNI inexistente: 404', async () => {
    const res = await consultar('99999999');
    expect(res.statusCode).toBe(404);
    expect(res.json()).toEqual({ error: 'No encontramos ese DNI' });
  });

  it('alumna inactiva: 404', async () => {
    await seed({ isActive: false });
    const res = await consultar('30123456');
    expect(res.statusCode).toBe(404);
    expect(res.json()).toEqual({ error: 'No encontramos ese DNI' });
  });

  it('DNI con letras: 400', async () => {
    const res = await consultar('hola');
    expect(res.statusCode).toBe(400);
    expect(res.json()).toEqual({ error: 'DNI inválido' });
  });

  it('la consulta número 11 en un minuto da 429', async () => {
    await seed();
    for (let i = 0; i < 10; i++) expect((await consultar('30123456')).statusCode).toBe(200);
    expect((await consultar('30123456')).statusCode).toBe(429);
  });
});
