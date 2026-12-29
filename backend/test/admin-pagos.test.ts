import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { payments } from '../src/db/schema.js';
import { authHeader, createTestContext } from './helpers.js';

type Ctx = Awaited<ReturnType<typeof createTestContext>>;

describe('Pagos manuales, resumen e historial', () => {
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
    planId = res.json().id;
  });
  afterEach(() => ctx.close());

  let dniSeq = 30000000;
  async function crearAlumna(
    firstName: string,
    endDate: string | null,
    extra: Record<string, unknown> = {},
  ): Promise<number> {
    const res = await ctx.app.inject({
      method: 'POST',
      url: '/api/admin/alumnas',
      headers,
      payload: {
        firstName,
        lastName: 'Gómez',
        dni: String(dniSeq++),
        email: null,
        phone: null,
        planId,
        endDate,
        ...extra,
      },
    });
    expect(res.statusCode).toBe(201);
    return res.json().id;
  }
  const pagoManual = (studentId: number, method = 'efectivo') =>
    ctx.app.inject({ method: 'POST', url: '/api/admin/pagos/manual', headers, payload: { studentId, method } });
  const listarPagos = (qs = '') =>
    ctx.app.inject({ method: 'GET', url: `/api/admin/pagos${qs}`, headers });

  it('pago manual en efectivo renueva, queda en el historial y no manda Telegram', async () => {
    const id = await crearAlumna('Ana', '2027-01-05');
    const res = await pagoManual(id);
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ endDate: '2027-02-09' });

    const lista = await listarPagos('?mes=2027-01');
    expect(lista.statusCode).toBe(200);
    const body = lista.json();
    expect(body.pagos).toHaveLength(1);
    expect(body.pagos[0]).toMatchObject({
      studentId: id,
      alumnaNombre: 'Ana Gómez',
      planName: 'Mensual',
      amount: 25000,
      method: 'efectivo',
      status: 'aprobado',
    });
    expect(body.pagos[0].approvedAt).toMatch(/Z$/);
    expect(body.totalAprobado).toBe(25000);
    expect(ctx.owner.messages).toEqual([]);
  });

  it('pago manual: 404 si la alumna no existe o está inactiva', async () => {
    const inactiva = await crearAlumna('Inés', null, { isActive: false });
    for (const id of [9999, inactiva]) {
      const res = await pagoManual(id);
      expect(res.statusCode).toBe(404);
      expect(res.json()).toEqual({ error: 'No encontramos esa alumna' });
    }
  });

  it('el resumen cuenta por estado, lista próximos y suma lo cobrado en el mes', async () => {
    const alDia = await crearAlumna('Ana', '2027-03-01');
    await crearAlumna('Bea', '2027-01-12');
    await crearAlumna('Cata', '2027-01-01');
    await crearAlumna('Dani', null);
    expect((await pagoManual(alDia, 'transferencia')).statusCode).toBe(200);

    const res = await ctx.app.inject({ method: 'GET', url: '/api/admin/resumen', headers });
    expect(res.statusCode).toBe(200);
    const r = res.json();
    expect(r).toMatchObject({ alDia: 1, porVencer: 1, vencidas: 1, sinMembresia: 1, cobradoMes: 25000 });
    expect(r.proximos).toHaveLength(1);
    expect(r.proximos[0]).toMatchObject({ firstName: 'Bea', endDate: '2027-01-12', estado: 'por_vencer' });
    expect(r.ultimosPagos).toHaveLength(1);
    expect(r.ultimosPagos[0].method).toBe('transferencia');
  });

  it('un pago aprobado el 31/01 a las 23:30 hora local cuenta en enero y no en febrero', async () => {
    const id = await crearAlumna('Ana', '2027-01-20');
    await ctx.db.insert(payments).values({
      studentId: id,
      planId,
      amount: 25000,
      method: 'efectivo',
      status: 'aprobado',
      createdAt: new Date('2027-01-31T23:30:00-03:00'),
      approvedAt: new Date('2027-01-31T23:30:00-03:00'),
    });
    const enero = (await listarPagos('?mes=2027-01')).json();
    const febrero = (await listarPagos('?mes=2027-02')).json();
    expect(enero.pagos).toHaveLength(1);
    expect(enero.totalAprobado).toBe(25000);
    expect(febrero.pagos).toHaveLength(0);
    expect(febrero.totalAprobado).toBe(0);
  });

  it('filtra por estado y valida el mes', async () => {
    const id = await crearAlumna('Ana', '2027-01-20');
    await pagoManual(id);
    await ctx.db.insert(payments).values({
      studentId: id,
      planId,
      amount: 25000,
      method: 'mercadopago',
      status: 'pendiente',
      createdAt: ctx.clock.now(),
    });
    const aprobados = (await listarPagos('?mes=2027-01&estado=aprobado')).json();
    expect(aprobados.pagos).toHaveLength(1);
    const todos = (await listarPagos()).json();
    expect(todos.pagos).toHaveLength(2);
    expect(todos.totalAprobado).toBe(25000);
    expect((await listarPagos('?mes=enero')).statusCode).toBe(400);
  });

  it('la prueba de Telegram manda el mensaje y da 502 si falla', async () => {
    const ok = await ctx.app.inject({ method: 'POST', url: '/api/admin/telegram/prueba', headers });
    expect(ok.statusCode).toBe(200);
    expect(ok.json()).toEqual({ ok: true });
    expect(ctx.owner.messages).toEqual(['✅ Body Energy: los avisos de pagos llegan a este chat.']);

    ctx.owner.fail = true;
    const fail = await ctx.app.inject({ method: 'POST', url: '/api/admin/telegram/prueba', headers });
    expect(fail.statusCode).toBe(502);
    expect(fail.json()).toEqual({ error: 'No se pudo enviar el mensaje de Telegram' });
  });

  it('la prueba de Telegram da 502 si Telegram no está configurado en el servidor', async () => {
    const sin = await createTestContext({}, { telegramConfigured: false });
    try {
      const res = await sin.app.inject({
        method: 'POST',
        url: '/api/admin/telegram/prueba',
        headers: await authHeader(sin),
      });
      expect(res.statusCode).toBe(502);
      expect(res.json()).toEqual({ error: 'Telegram no está configurado en el servidor' });
      expect(sin.owner.messages).toEqual([]);
    } finally {
      await sin.close();
    }
  });
});
