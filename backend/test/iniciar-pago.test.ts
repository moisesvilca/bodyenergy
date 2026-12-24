import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { payments, plans, students } from '../src/db/schema.js';
import { createTestContext } from './helpers.js';

describe('POST /api/pagos/iniciar', () => {
  let ctx: Awaited<ReturnType<typeof createTestContext>>;

  beforeEach(async () => {
    ctx = await createTestContext();
  });
  afterEach(async () => {
    await ctx.close();
  });

  async function seed() {
    const [plan] = await ctx.db
      .insert(plans)
      .values({ name: 'Mensual', price: 25000, durationDays: 30 })
      .returning();
    const [alumna] = await ctx.db
      .insert(students)
      .values({ firstName: 'María', lastName: 'Gómez', dni: '30123456', planId: plan!.id })
      .returning();
    return { plan: plan!, alumna: alumna! };
  }

  const iniciar = (payload: unknown) =>
    ctx.app.inject({ method: 'POST', url: '/api/pagos/iniciar', payload: payload as object });

  it('crea un pago pendiente y devuelve la URL de checkout', async () => {
    const { plan, alumna } = await seed();
    ctx.mp.createPreference = async (i) => {
      ctx.mp.preferences.push(i);
      return { checkoutUrl: 'https://mp.test/x' };
    };
    const res = await iniciar({ documento: '30.123.456' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ checkoutUrl: 'https://mp.test/x' });

    const rows = await ctx.db.select().from(payments);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      studentId: alumna.id,
      planId: plan.id,
      amount: 25000,
      method: 'mercadopago',
      status: 'pendiente',
    });
    expect(ctx.mp.preferences[0]).toEqual({
      paymentId: rows[0]!.id,
      title: 'Plan Mensual - Body Energy',
      amount: 25000,
      planId: plan.id,
    });
  });

  it('ignora un planId enviado en el body', async () => {
    const { plan } = await seed();
    const res = await iniciar({ documento: '30123456', planId: 999 });
    expect(res.statusCode).toBe(200);
    expect(ctx.mp.preferences[0]).toMatchObject({ planId: plan.id, amount: 25000 });
    expect((await ctx.db.select().from(payments))[0]!.planId).toBe(plan.id);
  });

  it('si Mercado Pago falla: 502 y el pago queda cancelado', async () => {
    await seed();
    ctx.mp.createPreference = async () => {
      throw new Error('MP caído');
    };
    const res = await iniciar({ documento: '30123456' });
    expect(res.statusCode).toBe(502);
    expect(res.json()).toEqual({ error: 'No pudimos conectar con Mercado Pago. Probá de nuevo.' });
    const rows = await ctx.db.select().from(payments);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.status).toBe('cancelado');
  });

  it('DNI inválido: 400; inexistente: 404', async () => {
    const bad = await iniciar({ documento: 'hola' });
    expect(bad.statusCode).toBe(400);
    expect(bad.json()).toEqual({ error: 'DNI inválido' });
    const missing = await iniciar({ documento: '99999999' });
    expect(missing.statusCode).toBe(404);
    expect(missing.json()).toEqual({ error: 'No encontramos ese DNI' });
    expect(await ctx.db.select().from(payments)).toHaveLength(0);
  });

  it('la solicitud número 11 en un minuto da 429', async () => {
    await seed();
    for (let i = 0; i < 10; i++) expect((await iniciar({ documento: '30123456' })).statusCode).toBe(200);
    expect((await iniciar({ documento: '30123456' })).statusCode).toBe(429);
  });
});
