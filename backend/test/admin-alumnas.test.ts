import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { payments } from '../src/db/schema.js';
import { authHeader, createTestContext } from './helpers.js';

type Ctx = Awaited<ReturnType<typeof createTestContext>>;

describe('ABM de planes y alumnas', () => {
  let ctx: Ctx;
  let headers: { authorization: string };
  let planId: number;

  beforeEach(async () => {
    ctx = await createTestContext(); // hoy: 2027-01-10
    headers = await authHeader(ctx);
    const res = await ctx.app.inject({
      method: 'POST',
      url: '/api/admin/planes',
      headers,
      payload: { name: 'Mensual', price: 25000, durationDays: 30 },
    });
    expect(res.statusCode).toBe(201);
    planId = res.json().id;
  });
  afterEach(() => ctx.close());

  const crear = (extra: Record<string, unknown> = {}) =>
    ctx.app.inject({
      method: 'POST',
      url: '/api/admin/alumnas',
      headers,
      payload: {
        firstName: 'Ana',
        lastName: 'Pérez',
        dni: '30.123.456',
        email: null,
        phone: null,
        planId,
        endDate: '2027-01-12',
        ...extra,
      },
    });
  const listar = (qs = '') => ctx.app.inject({ method: 'GET', url: `/api/admin/alumnas${qs}`, headers });

  it('crear un plan da 201 y el listado lo devuelve', async () => {
    const res = await ctx.app.inject({ method: 'GET', url: '/api/admin/planes', headers });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual([{ id: planId, name: 'Mensual', price: 25000, durationDays: 30, isActive: true }]);
  });

  it('PUT de un plan lo actualiza y 404 si no existe', async () => {
    const ok = await ctx.app.inject({
      method: 'PUT',
      url: `/api/admin/planes/${planId}`,
      headers,
      payload: { name: 'Mensual', price: 28000, durationDays: 30, isActive: true },
    });
    expect(ok.statusCode).toBe(200);
    expect(ok.json().price).toBe(28000);
    const no = await ctx.app.inject({
      method: 'PUT',
      url: '/api/admin/planes/999',
      headers,
      payload: { name: 'X', price: 1, durationDays: 1, isActive: true },
    });
    expect(no.statusCode).toBe(404);
    expect(no.json()).toEqual({ error: 'No encontrado' });
  });

  it('crea una alumna con DNI con puntos, por_vencer, sin pagos', async () => {
    const res = await crear();
    expect(res.statusCode).toBe(201);
    expect(res.json().dni).toBe('30123456');
    expect(res.json().estado).toBe('por_vencer');
    expect(await ctx.db.select().from(payments)).toHaveLength(0);
  });

  it('DNI duplicado da 409', async () => {
    await crear();
    const res = await crear({ dni: '30123456' });
    expect(res.statusCode).toBe(409);
    expect(res.json().error).toBe('Ya existe una alumna con ese DNI');
  });

  it('DNI inválido da 400', async () => {
    const res = await crear({ dni: 'abc' });
    expect(res.statusCode).toBe(400);
    expect(res.json()).toEqual({ error: 'DNI inválido' });
  });

  it('plan inexistente da 400', async () => {
    const res = await crear({ planId: 999 });
    expect(res.statusCode).toBe(400);
    expect(res.json()).toEqual({ error: 'Plan inexistente' });
  });

  it('sin endDate queda sin_membresia', async () => {
    const res = await crear({ endDate: null });
    expect(res.statusCode).toBe(201);
    expect(res.json().estado).toBe('sin_membresia');
    expect(res.json().endDate).toBeNull();
  });

  it('PUT con endDate deja al_dia; endDate null no toca la membresía', async () => {
    const { id } = (await crear()).json();
    const base = { firstName: 'Ana', lastName: 'Pérez', dni: '30123456', email: null, phone: null, planId };
    const a = await ctx.app.inject({
      method: 'PUT',
      url: `/api/admin/alumnas/${id}`,
      headers,
      payload: { ...base, endDate: '2027-03-01' },
    });
    expect(a.statusCode).toBe(200);
    expect(a.json().estado).toBe('al_dia');
    const b = await ctx.app.inject({
      method: 'PUT',
      url: `/api/admin/alumnas/${id}`,
      headers,
      payload: { ...base, firstName: 'Anita', endDate: null },
    });
    expect(b.json().endDate).toBe('2027-03-01');
    expect(b.json().firstName).toBe('Anita');
  });

  it('PUT de alumna inexistente da 404 y con DNI de otra da 409', async () => {
    const base = { firstName: 'B', lastName: 'C', email: null, phone: null, planId, endDate: null };
    const no = await ctx.app.inject({
      method: 'PUT',
      url: '/api/admin/alumnas/999',
      headers,
      payload: { ...base, dni: '11111111' },
    });
    expect(no.statusCode).toBe(404);
    expect(no.json()).toEqual({ error: 'No encontrado' });
    await crear();
    const otra = (await crear({ dni: '40111222' })).json();
    const dup = await ctx.app.inject({
      method: 'PUT',
      url: `/api/admin/alumnas/${otra.id}`,
      headers,
      payload: { ...base, dni: '30123456' },
    });
    expect(dup.statusCode).toBe(409);
  });

  it('filtra por estado', async () => {
    await crear();
    await crear({ dni: '40111222', lastName: 'Gómez', endDate: '2027-06-01' });
    const res = await listar('?estado=por_vencer');
    expect(res.json().map((a: { dni: string }) => a.dni)).toEqual(['30123456']);
  });

  it('busca por DNI parcial', async () => {
    await crear();
    await crear({ dni: '40111222', lastName: 'Gómez' });
    const res = await listar('?q=3012');
    expect(res.json().map((a: { dni: string }) => a.dni)).toEqual(['30123456']);
  });

  it('ordena por apellido', async () => {
    await crear({ lastName: 'Zeta' });
    await crear({ dni: '40111222', lastName: 'Alfa' });
    const res = await listar();
    expect(res.json().map((a: { lastName: string }) => a.lastName)).toEqual(['Alfa', 'Zeta']);
  });

  it('la baja (isActive:false) la saca del listado por defecto', async () => {
    const { id } = (await crear()).json();
    const put = await ctx.app.inject({
      method: 'PUT',
      url: `/api/admin/alumnas/${id}`,
      headers,
      payload: { firstName: 'Ana', lastName: 'Pérez', dni: '30123456', email: null, phone: null, planId, endDate: null, isActive: false },
    });
    expect(put.statusCode).toBe(200);
    expect((await listar()).json()).toHaveLength(0);
    expect((await listar('?incluirInactivas=1')).json()).toHaveLength(1);
    // Con estado, las inactivas quedan afuera aunque se pidan.
    expect((await listar('?estado=por_vencer&incluirInactivas=1')).json()).toHaveLength(0);
  });
});
