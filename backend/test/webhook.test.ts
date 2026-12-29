import { createHmac } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { memberships, payments, plans, students } from '../src/db/schema.js';
import { verifyMpSignature } from '../src/integrations/mpSignature.js';
import { mapMpStatus } from '../src/services/payments.js';
import { createTestContext } from './helpers.js';

const SECRET = 'test-webhook-secret';

function sign(dataId: string, requestId: string, ts: string, secret = SECRET): string {
  const manifest = `id:${dataId.toLowerCase()};request-id:${requestId};ts:${ts};`;
  return `ts=${ts},v1=${createHmac('sha256', secret).update(manifest).digest('hex')}`;
}

describe('verifyMpSignature', () => {
  const base = { dataId: 'ABC123', xRequestId: 'req-1', secret: SECRET };

  it('acepta la firma correcta (data.id en minúsculas en el manifest)', () => {
    expect(verifyMpSignature({ ...base, xSignature: sign('ABC123', 'req-1', '1700000000') })).toBe(true);
  });

  it('rechaza un v1 alterado, otro secret, sin header o mal formado', () => {
    const ok = sign('ABC123', 'req-1', '1700000000');
    const tampered = ok.slice(0, -1) + (ok.endsWith('0') ? '1' : '0');
    expect(verifyMpSignature({ ...base, xSignature: tampered })).toBe(false);
    expect(verifyMpSignature({ ...base, xSignature: sign('ABC123', 'req-1', '1700000000', 'otro') })).toBe(false);
    expect(verifyMpSignature({ ...base, xSignature: undefined })).toBe(false);
    expect(verifyMpSignature({ ...base, xSignature: 'basura' })).toBe(false);
    expect(verifyMpSignature({ ...base, xSignature: 'ts=1,v1=abc' })).toBe(false);
    // v1 válido seguido de basura: Buffer.from(…, 'hex') lo truncaría y lo aceptaría.
    expect(verifyMpSignature({ ...base, xSignature: `${ok}zz` })).toBe(false);
    expect(verifyMpSignature({ ...base, xSignature: `${ok}00` })).toBe(false);
    expect(verifyMpSignature({ ...base, xRequestId: undefined, xSignature: ok })).toBe(false);
  });
});

describe('mapMpStatus', () => {
  it('traduce los estados de Mercado Pago', () => {
    expect(mapMpStatus('approved')).toBe('aprobado');
    expect(mapMpStatus('rejected')).toBe('rechazado');
    expect(mapMpStatus('cancelled')).toBe('cancelado');
    expect(mapMpStatus('refunded')).toBe('devuelto');
    expect(mapMpStatus('charged_back')).toBe('devuelto');
    expect(mapMpStatus('pending')).toBe('pendiente');
    expect(mapMpStatus('in_process')).toBe('pendiente');
    expect(mapMpStatus('authorized')).toBe('pendiente');
  });
});

describe('POST /api/webhooks/mercadopago', () => {
  let ctx: Awaited<ReturnType<typeof createTestContext>>;

  beforeEach(async () => {
    ctx = await createTestContext();
    ctx.clock.set('2027-01-10T12:00:00-03:00');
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
    await ctx.db
      .insert(memberships)
      .values({ studentId: alumna!.id, planId: plan!.id, startDate: '2026-12-13', endDate: '2027-01-12' });
    const [pago] = await ctx.db
      .insert(payments)
      .values({
        studentId: alumna!.id,
        planId: plan!.id,
        amount: 25000,
        method: 'mercadopago',
        status: 'pendiente',
      })
      .returning();
    return { plan: plan!, alumna: alumna!, pago: pago! };
  }

  function webhook(mpId: string, opts: { type?: string; signed?: boolean } = {}) {
    const type = opts.type ?? 'payment';
    const requestId = `req-${mpId}`;
    const headers: Record<string, string> = {};
    if (opts.signed !== false) {
      headers['x-signature'] = sign(mpId, requestId, '1700000000');
      headers['x-request-id'] = requestId;
    }
    return ctx.app.inject({
      method: 'POST',
      url: `/api/webhooks/mercadopago?type=${type}&data.id=${mpId}`,
      headers,
      payload: { action: 'payment.updated' },
    });
  }

  const endDateOf = async (studentId: number) =>
    (await ctx.db.select().from(memberships).where(eq(memberships.studentId, studentId)))[0]!.endDate;

  it('sin firma: 401', async () => {
    const res = await webhook('111', { signed: false });
    expect(res.statusCode).toBe(401);
    expect(ctx.mp.getPaymentCalls).toEqual([]);
  });

  it('con firma de otro secret: 401', async () => {
    const res = await ctx.app.inject({
      method: 'POST',
      url: '/api/webhooks/mercadopago?type=payment&data.id=111',
      headers: { 'x-signature': sign('111', 'r', '1', 'otro'), 'x-request-id': 'r' },
      payload: {},
    });
    expect(res.statusCode).toBe(401);
  });

  it('otro tópico (merchant_order): 200 sin consultar a MP', async () => {
    const res = await webhook('111', { type: 'merchant_order', signed: false });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ ok: true });
    expect(ctx.mp.getPaymentCalls).toEqual([]);
  });

  it('también lee type y data.id del body', async () => {
    const { pago, alumna } = await seed();
    ctx.mp.setPayment('777', { status: 'approved', externalReference: pago.id, amount: 25000 });
    const res = await ctx.app.inject({
      method: 'POST',
      url: '/api/webhooks/mercadopago',
      headers: { 'x-signature': sign('777', 'rb', '1'), 'x-request-id': 'rb' },
      payload: { type: 'payment', data: { id: 777 } },
    });
    expect(res.statusCode).toBe(200);
    expect(await endDateOf(alumna.id)).toBe('2027-02-11');
  });

  it('pago aprobado: acredita, renueva y avisa al dueño', async () => {
    const { pago, alumna } = await seed();
    ctx.mp.setPayment('111', { status: 'approved', externalReference: pago.id, amount: 25000 });
    const res = await webhook('111');
    expect(res.statusCode).toBe(200);

    const [row] = await ctx.db.select().from(payments).where(eq(payments.id, pago.id));
    expect(row).toMatchObject({ status: 'aprobado', mpPaymentId: '111' });
    expect(row!.approvedAt).not.toBeNull();
    expect(await endDateOf(alumna.id)).toBe('2027-02-11');
    expect(ctx.owner.messages).toEqual(['💸 Pagó María Gómez · Plan Mensual · $25.000 · vence 11/02/2027']);
  });

  it('el mismo webhook dos veces: renueva y avisa una sola vez', async () => {
    const { pago, alumna } = await seed();
    ctx.mp.setPayment('111', { status: 'approved', externalReference: pago.id, amount: 25000 });
    await webhook('111');
    await webhook('111');
    expect(await endDateOf(alumna.id)).toBe('2027-02-11');
    expect(ctx.owner.messages).toHaveLength(1);
    expect(await ctx.db.select().from(payments)).toHaveLength(1);
  });

  it('el mismo webhook en paralelo: renueva y avisa una sola vez', async () => {
    const { pago, alumna } = await seed();
    ctx.mp.setPayment('111', { status: 'approved', externalReference: pago.id, amount: 25000 });
    const results = await Promise.all([webhook('111'), webhook('111'), webhook('111')]);
    expect(results.map((r) => r.statusCode)).toEqual([200, 200, 200]);
    expect(await endDateOf(alumna.id)).toBe('2027-02-11');
    expect(ctx.owner.messages).toHaveLength(1);
    expect(await ctx.db.select().from(payments)).toHaveLength(1);
  });

  it('primero pending y después approved (mismo id): renueva una sola vez', async () => {
    const { pago, alumna } = await seed();
    ctx.mp.setPayment('111', { status: 'pending', externalReference: pago.id, amount: 25000 });
    await webhook('111');
    expect(await endDateOf(alumna.id)).toBe('2027-01-12');
    expect(ctx.owner.messages).toEqual([]);

    ctx.mp.setPayment('111', { status: 'approved', externalReference: pago.id, amount: 25000 });
    await webhook('111');
    await webhook('111');
    expect(await endDateOf(alumna.id)).toBe('2027-02-11');
    expect(ctx.owner.messages).toHaveLength(1);
  });

  it('rejected: no renueva y no avisa', async () => {
    const { pago, alumna } = await seed();
    ctx.mp.setPayment('111', { status: 'rejected', externalReference: pago.id, amount: 25000 });
    const res = await webhook('111');
    expect(res.statusCode).toBe(200);
    const [row] = await ctx.db.select().from(payments).where(eq(payments.id, pago.id));
    expect(row!.status).toBe('rechazado');
    expect(await endDateOf(alumna.id)).toBe('2027-01-12');
    expect(ctx.owner.messages).toEqual([]);
  });

  it('segundo pago aprobado con otro id dentro de 24 h: extiende y advierte', async () => {
    const { pago, alumna } = await seed();
    ctx.mp.setPayment('111', { status: 'approved', externalReference: pago.id, amount: 25000 });
    await webhook('111');

    ctx.clock.set('2027-01-10T18:00:00-03:00');
    ctx.mp.setPayment('222', { status: 'approved', externalReference: pago.id, amount: 25000 });
    await webhook('222');

    expect(await endDateOf(alumna.id)).toBe('2027-03-13');
    const rows = await ctx.db.select().from(payments);
    expect(rows).toHaveLength(2);
    expect(rows.every((r) => r.status === 'aprobado')).toBe(true);
    expect(ctx.owner.messages).toHaveLength(2);
    expect(ctx.owner.messages[1]).toContain('⚠️ Segundo pago en 24 h');
    expect(ctx.owner.messages[1]).toContain('hasta 13/03/2027');
  });

  it('otro pago aprobado hace más de 24 h no cuenta como duplicado', async () => {
    const { pago } = await seed();
    ctx.mp.setPayment('111', { status: 'approved', externalReference: pago.id, amount: 25000 });
    await webhook('111');
    ctx.clock.set('2027-01-12T12:00:00-03:00');
    ctx.mp.setPayment('222', { status: 'approved', externalReference: pago.id, amount: 25000 });
    await webhook('222');
    expect(ctx.owner.messages[1]).not.toContain('Segundo pago');
  });

  it('externalReference desconocido: 200 y no cambia nada', async () => {
    const { alumna } = await seed();
    ctx.mp.setPayment('111', {
      status: 'approved',
      externalReference: '00000000-0000-4000-8000-000000000000',
      amount: 25000,
    });
    ctx.mp.setPayment('112', { status: 'approved', externalReference: 'basura', amount: 25000 });
    ctx.mp.setPayment('113', { status: 'approved', externalReference: null, amount: 25000 });
    for (const id of ['111', '112', '113']) expect((await webhook(id)).statusCode).toBe(200);
    expect(await endDateOf(alumna.id)).toBe('2027-01-12');
    expect(await ctx.db.select().from(payments)).toHaveLength(1);
    expect(ctx.owner.messages).toEqual([]);
  });

  it('aviso al dueño caído: 200 y el pago queda aprobado y renovado', async () => {
    const { pago, alumna } = await seed();
    ctx.owner.fail = true;
    ctx.mp.setPayment('111', { status: 'approved', externalReference: pago.id, amount: 25000 });
    const res = await webhook('111');
    expect(res.statusCode).toBe(200);
    const [row] = await ctx.db.select().from(payments).where(eq(payments.id, pago.id));
    expect(row!.status).toBe('aprobado');
    expect(await endDateOf(alumna.id)).toBe('2027-02-11');
  });

  it('de aprobado a refunded: queda devuelto, no toca la membresía y avisa', async () => {
    const { pago, alumna } = await seed();
    ctx.mp.setPayment('111', { status: 'approved', externalReference: pago.id, amount: 25000 });
    await webhook('111');
    ctx.mp.setPayment('111', { status: 'refunded', externalReference: pago.id, amount: 25000 });
    const res = await webhook('111');
    expect(res.statusCode).toBe(200);
    const [row] = await ctx.db.select().from(payments).where(eq(payments.id, pago.id));
    expect(row!.status).toBe('devuelto');
    expect(await endDateOf(alumna.id)).toBe('2027-02-11');
    expect(ctx.owner.messages).toHaveLength(2);
    expect(ctx.owner.messages[1]).toMatch(/^⚠️ Se devolvió/);
  });

  it('un aprobado fuera de orden no pisa un devuelto', async () => {
    const { pago, alumna } = await seed();
    ctx.mp.setPayment('111', { status: 'approved', externalReference: pago.id, amount: 25000 });
    await webhook('111');
    ctx.mp.setPayment('111', { status: 'refunded', externalReference: pago.id, amount: 25000 });
    await webhook('111');
    // Reintento viejo con approved: ya está devuelto, no se vuelve a acreditar.
    ctx.mp.setPayment('111', { status: 'approved', externalReference: pago.id, amount: 25000 });
    await webhook('111');
    const [row] = await ctx.db.select().from(payments).where(eq(payments.id, pago.id));
    expect(row!.status).toBe('devuelto');
    expect(await endDateOf(alumna.id)).toBe('2027-02-11');
    expect(ctx.owner.messages).toHaveLength(2);
  });

  it('un segundo pago real sobre una preferencia ya devuelta se acredita en una fila nueva', async () => {
    const { pago, alumna } = await seed();
    ctx.mp.setPayment('111', { status: 'approved', externalReference: pago.id, amount: 25000 });
    await webhook('111');
    ctx.mp.setPayment('111', { status: 'refunded', externalReference: pago.id, amount: 25000 });
    await webhook('111');
    expect(await endDateOf(alumna.id)).toBe('2027-02-11');

    ctx.clock.set('2027-01-12T12:00:00-03:00');
    ctx.mp.setPayment('222', { status: 'approved', externalReference: pago.id, amount: 25000 });
    const res = await webhook('222');
    expect(res.statusCode).toBe(200);

    const rows = await ctx.db.select().from(payments);
    expect(rows).toHaveLength(2);
    const nuevo = rows.find((r) => r.mpPaymentId === '222');
    expect(nuevo).toMatchObject({ status: 'aprobado', studentId: alumna.id, amount: 25000 });
    expect(rows.find((r) => r.mpPaymentId === '111')!.status).toBe('devuelto');
    expect(await endDateOf(alumna.id)).toBe('2027-03-13');
    expect(ctx.owner.messages).toHaveLength(3);
    expect(ctx.owner.messages[2]).toMatch(/^💸 Pagó María Gómez/);
  });

  it('si MP falla al consultar el pago: 500 para que reintente', async () => {
    const res = await webhook('999'); // FakeMp lanza: no está cargado
    expect(res.statusCode).toBe(500);
  });

  it('si MP no conoce el pago (404): 200 y no cambia nada', async () => {
    const { alumna } = await seed();
    ctx.mp.unknownIds.add('123456');
    const res = await webhook('123456');
    expect(res.statusCode).toBe(200);
    expect(await endDateOf(alumna.id)).toBe('2027-01-12');
    expect(ctx.owner.messages).toEqual([]);
  });

  it('charged_back después de aprobado: queda devuelto, sin renovar y con aviso', async () => {
    const { pago, alumna } = await seed();
    ctx.mp.setPayment('111', { status: 'approved', externalReference: pago.id, amount: 25000 });
    await webhook('111');
    ctx.mp.setPayment('111', { status: 'charged_back', externalReference: pago.id, amount: 25000 });
    const res = await webhook('111');
    expect(res.statusCode).toBe(200);
    const [row] = await ctx.db.select().from(payments).where(eq(payments.id, pago.id));
    expect(row!.status).toBe('devuelto');
    expect(await endDateOf(alumna.id)).toBe('2027-02-11');
    expect(ctx.owner.messages).toHaveLength(2);
    expect(ctx.owner.messages[1]).toMatch(/^⚠️ Se devolvió/);
  });

  it('cancelled: queda cancelado, sin renovar y sin aviso', async () => {
    const { pago, alumna } = await seed();
    ctx.mp.setPayment('111', { status: 'cancelled', externalReference: pago.id, amount: 25000 });
    const res = await webhook('111');
    expect(res.statusCode).toBe(200);
    const [row] = await ctx.db.select().from(payments).where(eq(payments.id, pago.id));
    expect(row!.status).toBe('cancelado');
    expect(await endDateOf(alumna.id)).toBe('2027-01-12');
    expect(ctx.owner.messages).toEqual([]);
  });

  it('redondea el monto de MP al guardarlo', async () => {
    const { pago } = await seed();
    ctx.mp.setPayment('111', { status: 'approved', externalReference: pago.id, amount: 25000.4 });
    await webhook('111');
    const [row] = await ctx.db.select().from(payments).where(eq(payments.id, pago.id));
    expect(row!.amount).toBe(25000);
    expect(ctx.owner.messages[0]).not.toContain('Monto recibido menor');
  });

  it('un monto menor al del plan se guarda y el aviso lo advierte', async () => {
    const { pago } = await seed();
    ctx.mp.setPayment('111', { status: 'approved', externalReference: pago.id, amount: 20000 });
    await webhook('111');
    const [row] = await ctx.db.select().from(payments).where(eq(payments.id, pago.id));
    expect(row!.amount).toBe(20000);
    expect(ctx.owner.messages[0]).toContain(
      '\n⚠️ Monto recibido menor al del plan ($20.000 de $25.000)',
    );
  });

  it('el reintento de un intento reemplazado no crea filas nuevas', async () => {
    const { pago } = await seed();
    ctx.mp.setPayment('111', { status: 'rejected', externalReference: pago.id, amount: 25000 });
    await webhook('111');
    ctx.mp.setPayment('222', { status: 'approved', externalReference: pago.id, amount: 25000 });
    await webhook('222');
    expect(await ctx.db.select().from(payments)).toHaveLength(1);

    // Reintento de A (rechazado) sobre una referencia ya aprobada por B.
    await webhook('111');
    const rows = await ctx.db.select().from(payments);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ status: 'aprobado', mpPaymentId: '222' });
  });
});
