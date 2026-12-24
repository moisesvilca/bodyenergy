import type { PagoEstado } from '@bodyenergy/shared';
import { and, eq, gte, ne } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { memberships, payments, plans, students } from '../db/schema.js';
import { normalizeDni } from '../domain/dni.js';
import { renewEndDate } from '../domain/membership.js';
import { HttpError } from '../errors.js';
import {
  MpPaymentNotFound,
  type MercadoPagoGateway,
  type MpStatus,
  type OwnerNotifier,
} from '../integrations/types.js';
import { formatARS, pagoAprobadoMsg, pagoDevueltoMsg } from './messages.js';
import { findActiveStudentByDni } from './students.js';

/** Subconjunto del logger de Fastify (pino) que usan los servicios. */
export interface Logger {
  error(obj: unknown, msg?: string): void;
  warn(obj: unknown, msg?: string): void;
}

/** Transacción de drizzle (o la propia `Db`): ambas exponen la misma API de consultas. */
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];
type PaymentRow = typeof payments.$inferSelect;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VENTANA_DUPLICADO_MS = 24 * 60 * 60 * 1000;

/**
 * Crea el pago `pendiente` y la preferencia de Checkout Pro.
 * El plan y el monto salen siempre de la alumna en la base, nunca del request.
 */
export async function startPayment(
  deps: { db: Db; mp: MercadoPagoGateway; log?: Logger },
  documento: string,
): Promise<{ checkoutUrl: string }> {
  const dni = normalizeDni(documento);
  if (dni === null) throw new HttpError(400, 'DNI inválido');
  const found = await findActiveStudentByDni(deps.db, dni);
  if (!found) throw new HttpError(404, 'No encontramos ese DNI');
  const { student, plan } = found;

  const [payment] = await deps.db
    .insert(payments)
    .values({
      studentId: student.id,
      planId: student.planId,
      amount: plan.price,
      method: 'mercadopago',
      status: 'pendiente',
    })
    .returning();

  try {
    const { checkoutUrl } = await deps.mp.createPreference({
      paymentId: payment!.id,
      title: `Plan ${plan.name} - Body Energy`,
      amount: plan.price,
      planId: student.planId,
    });
    return { checkoutUrl };
  } catch (err) {
    deps.log?.error({ err, paymentId: payment!.id }, 'No se pudo crear la preferencia de Mercado Pago');
    await deps.db.update(payments).set({ status: 'cancelado' }).where(eq(payments.id, payment!.id));
    throw new HttpError(502, 'No pudimos conectar con Mercado Pago. Probá de nuevo.');
  }
}

export function mapMpStatus(s: MpStatus): PagoEstado {
  switch (s) {
    case 'approved':
      return 'aprobado';
    case 'rejected':
      return 'rechazado';
    case 'cancelled':
      return 'cancelado';
    case 'refunded':
    case 'charged_back':
      return 'devuelto';
    default:
      return 'pendiente';
  }
}

export interface AppliedPayment {
  firstName: string;
  lastName: string;
  planName: string;
  amount: number;
  /** Monto del pago local antes de acreditar (el del plan al iniciar el pago). */
  esperado: number;
  endDate: string;
  duplicado: boolean;
}

/**
 * Acredita un pago: lo marca `aprobado`, renueva la membresía (upsert) y detecta
 * si la alumna ya tenía otro pago aprobado en las últimas 24 h.
 * Tiene que correr dentro de una transacción; la reusan el webhook y los pagos manuales.
 * Bloquea la fila de la alumna, así que dos acreditaciones de la misma alumna se serializan.
 */
export async function applyApprovedPayment(
  tx: Tx,
  payment: PaymentRow,
  ctx: { now: Date; today: string; mpPaymentId?: string; amount?: number },
): Promise<AppliedPayment> {
  const [student] = await tx
    .select()
    .from(students)
    .where(eq(students.id, payment.studentId))
    .for('update');
  const [plan] = await tx.select().from(plans).where(eq(plans.id, payment.planId));
  if (!student || !plan) throw new Error(`Pago ${payment.id}: alumna o plan inexistente`);

  const [membership] = await tx
    .select()
    .from(memberships)
    .where(eq(memberships.studentId, student.id))
    .for('update');

  const [otroReciente] = await tx
    .select({ id: payments.id })
    .from(payments)
    .where(
      and(
        eq(payments.studentId, student.id),
        eq(payments.status, 'aprobado'),
        ne(payments.id, payment.id),
        gte(payments.approvedAt, new Date(ctx.now.getTime() - VENTANA_DUPLICADO_MS)),
      ),
    )
    .limit(1);

  const endDate = renewEndDate(membership?.endDate ?? null, ctx.today, plan.durationDays);
  if (membership) {
    await tx
      .update(memberships)
      .set({ planId: plan.id, endDate })
      .where(eq(memberships.id, membership.id));
  } else {
    await tx
      .insert(memberships)
      .values({ studentId: student.id, planId: plan.id, startDate: ctx.today, endDate })
      .onConflictDoUpdate({ target: memberships.studentId, set: { planId: plan.id, endDate } });
  }

  const amount = ctx.amount !== undefined ? Math.round(ctx.amount) : payment.amount;
  await tx
    .update(payments)
    .set({
      status: 'aprobado',
      approvedAt: ctx.now,
      amount,
      ...(ctx.mpPaymentId !== undefined ? { mpPaymentId: ctx.mpPaymentId } : {}),
    })
    .where(eq(payments.id, payment.id));

  return {
    firstName: student.firstName,
    lastName: student.lastName,
    planName: plan.name,
    amount,
    esperado: payment.amount,
    endDate,
    duplicado: otroReciente !== undefined,
  };
}

/**
 * Pago en efectivo o transferencia cargado por el dueño: se inserta ya aprobado con el
 * plan ACTUAL de la alumna y se renueva con la misma función que el webhook. No avisa por Telegram.
 */
export async function registerManualPayment(
  db: Db,
  clock: { now(): Date; today(): string },
  studentId: number,
  method: 'efectivo' | 'transferencia',
): Promise<{ endDate: string }> {
  return db.transaction(async (tx) => {
    const [row] = await tx
      .select({ student: students, plan: plans })
      .from(students)
      .innerJoin(plans, eq(students.planId, plans.id))
      .where(and(eq(students.id, studentId), eq(students.isActive, true)));
    if (!row) throw new HttpError(404, 'No encontramos esa alumna');
    const now = clock.now();
    const [payment] = await tx
      .insert(payments)
      .values({
        studentId,
        planId: row.student.planId,
        amount: row.plan.price,
        method,
        status: 'pendiente',
        createdAt: now,
      })
      .returning();
    const applied = await applyApprovedPayment(tx, payment!, { now, today: clock.today() });
    return { endDate: applied.endDate };
  });
}

/**
 * Procesa un pago de Mercado Pago de forma idempotente (el webhook puede repetirse,
 * llegar fuera de orden o en paralelo). Nunca confía en el payload: consulta el pago a MP.
 * El Telegram sale después del commit y sus fallos no se propagan.
 */
export async function processMpPayment(
  deps: {
    db: Db;
    mp: MercadoPagoGateway;
    owner: OwnerNotifier;
    clock: { now(): Date; today(): string };
    log?: Logger;
  },
  mpPaymentId: string,
): Promise<void> {
  let mp: Awaited<ReturnType<MercadoPagoGateway['getPayment']>>;
  try {
    mp = await deps.mp.getPayment(mpPaymentId);
  } catch (err) {
    if (err instanceof MpPaymentNotFound) {
      // Un 404 no se arregla reintentando (p. ej. la simulación del panel de MP): se confirma con 200.
      deps.log?.warn({ mpPaymentId }, 'Mercado Pago no conoce ese pago');
      return;
    }
    throw err;
  }
  const reference = mp.externalReference;
  if (!reference || !UUID_RE.test(reference)) {
    deps.log?.warn({ mpPaymentId, externalReference: reference }, 'Pago de MP con referencia desconocida');
    return;
  }
  const newStatus = mapMpStatus(mp.status);
  const now = deps.clock.now();
  const today = deps.clock.today();

  const message = await deps.db.transaction(async (tx): Promise<string | null> => {
    // El pago referenciado es el punto de serialización: bloquearlo primero hace que
    // dos webhooks simultáneos del mismo pago de MP no inserten filas duplicadas.
    const [referenced] = await tx
      .select()
      .from(payments)
      .where(eq(payments.id, reference.toLowerCase()))
      .for('update');
    if (!referenced) {
      deps.log?.warn({ mpPaymentId, externalReference: reference }, 'Pago de MP sin pago local');
      return null;
    }

    let target: PaymentRow;
    const [byMpId] = await tx
      .select()
      .from(payments)
      .where(eq(payments.mpPaymentId, mpPaymentId))
      .for('update');
    if (byMpId) {
      target = byMpId;
    } else if (
      referenced.mpPaymentId === null ||
      (referenced.status !== 'aprobado' && referenced.status !== 'devuelto')
    ) {
      target = referenced;
    } else {
      // El pago referenciado ya está ocupado (aprobado o devuelto) por otro id de MP.
      // Solo un pago aprobado es un segundo pago real; el reintento de un intento
      // rechazado, pendiente, etc. no merece una fila nueva.
      if (newStatus !== 'aprobado') {
        deps.log?.warn(
          { mpPaymentId, paymentId: referenced.id, mpStatus: mp.status },
          'Webhook ignorado: el pago referenciado ya está ocupado por otro pago de MP',
        );
        return null;
      }
      const [created] = await tx
        .insert(payments)
        .values({
          studentId: referenced.studentId,
          planId: referenced.planId,
          amount: referenced.amount,
          method: 'mercadopago',
          status: 'pendiente',
        })
        .returning();
      target = created!;
    }

    // Un pago devuelto es terminal: un reintento viejo no lo vuelve a acreditar.
    if (target.status === 'devuelto') {
      deps.log?.warn(
        { mpPaymentId, paymentId: target.id, mpStatus: mp.status },
        'Webhook ignorado: el pago ya estaba devuelto',
      );
      return null;
    }

    if (target.status === 'aprobado') {
      // Repetido o fuera de orden: no se toca. Solo cuenta la devolución.
      if (newStatus !== 'devuelto') return null;
      await tx.update(payments).set({ status: 'devuelto' }).where(eq(payments.id, target.id));
      const [student] = await tx.select().from(students).where(eq(students.id, target.studentId));
      return pagoDevueltoMsg({
        nombre: student!.firstName,
        apellido: student!.lastName,
        monto: target.amount,
      });
    }

    if (newStatus === 'aprobado') {
      const applied = await applyApprovedPayment(tx, target, { now, today, mpPaymentId, amount: mp.amount });
      let msg = pagoAprobadoMsg({
        nombre: applied.firstName,
        apellido: applied.lastName,
        plan: applied.planName,
        monto: applied.amount,
        endDate: applied.endDate,
        duplicado: applied.duplicado,
      });
      if (applied.amount < applied.esperado) {
        deps.log?.warn(
          { mpPaymentId, paymentId: target.id, recibido: applied.amount, esperado: applied.esperado },
          'Monto recibido menor al del plan',
        );
        msg += `\n⚠️ Monto recibido menor al del plan (${formatARS(applied.amount)} de ${formatARS(applied.esperado)})`;
      }
      return msg;
    }

    if (newStatus === 'devuelto') {
      deps.log?.warn(
        { mpPaymentId, paymentId: target.id },
        'Pago devuelto sin haber sido acreditado: no hay membresía que revisar',
      );
    }
    // Cualquier otro estado: se registra y se asocia el id de MP; sin membresía ni aviso.
    await tx.update(payments).set({ status: newStatus, mpPaymentId }).where(eq(payments.id, target.id));
    return null;
  });

  if (message !== null) {
    try {
      await deps.owner.send(message);
    } catch (err) {
      deps.log?.error({ err, mpPaymentId }, 'No se pudo avisar al dueño por Telegram');
    }
  }
}
