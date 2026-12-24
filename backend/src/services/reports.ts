import type { Pago, PagoEstado, PagoMetodo, ResumenResponse } from '@bodyenergy/shared';
import { and, desc, eq, sql } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { payments, plans, students } from '../db/schema.js';
import { addDays } from '../domain/dates.js';
import { listStudents } from './students.js';

const pagoColumns = {
  id: payments.id,
  studentId: payments.studentId,
  firstName: students.firstName,
  lastName: students.lastName,
  planName: plans.name,
  amount: payments.amount,
  method: payments.method,
  status: payments.status,
  createdAt: payments.createdAt,
  approvedAt: payments.approvedAt,
};

function pagosQuery(db: Db) {
  return db
    .select(pagoColumns)
    .from(payments)
    .innerJoin(students, eq(payments.studentId, students.id))
    .innerJoin(plans, eq(payments.planId, plans.id));
}

function toPago(r: Awaited<ReturnType<typeof pagosQuery>>[number]): Pago {
  return {
    id: r.id,
    studentId: r.studentId,
    alumnaNombre: `${r.firstName} ${r.lastName}`,
    planName: r.planName,
    amount: r.amount,
    method: r.method as PagoMetodo,
    status: r.status as PagoEstado,
    createdAt: r.createdAt.toISOString(),
    approvedAt: r.approvedAt ? r.approvedAt.toISOString() : null,
  };
}

/** Mes `YYYY-MM` de una columna timestamptz, en la zona horaria del gimnasio. */
const mesLocal = (col: typeof payments.createdAt | typeof payments.approvedAt, tz: string) =>
  sql<string>`to_char(${col} AT TIME ZONE ${tz}, 'YYYY-MM')`;

/** Suma de los pagos aprobados cuyo `approvedAt` cae en `mes` (hora del gimnasio). */
export async function totalAprobadoDelMes(db: Db, tz: string, mes: string): Promise<number> {
  const [row] = await db
    .select({ total: sql<number>`coalesce(sum(${payments.amount}), 0)::int` })
    .from(payments)
    .where(and(eq(payments.status, 'aprobado'), sql`${mesLocal(payments.approvedAt, tz)} = ${mes}`));
  return row?.total ?? 0;
}

export async function listPayments(
  db: Db,
  tz: string,
  filtros: { mes: string; estado?: PagoEstado },
): Promise<{ pagos: Pago[]; totalAprobado: number }> {
  const conds = [sql`${mesLocal(payments.createdAt, tz)} = ${filtros.mes}`];
  if (filtros.estado) conds.push(eq(payments.status, filtros.estado));
  const rows = await pagosQuery(db)
    .where(and(...conds))
    .orderBy(desc(payments.createdAt));
  return { pagos: rows.map(toPago), totalAprobado: await totalAprobadoDelMes(db, tz, filtros.mes) };
}

export async function buildResumen(db: Db, tz: string, today: string): Promise<ResumenResponse> {
  const activas = await listStudents(db, today);
  const cuenta = (e: string) => activas.filter((a) => a.estado === e).length;
  const hasta = addDays(today, 7);
  const proximos = activas
    .filter((a) => a.endDate !== null && a.endDate >= today && a.endDate <= hasta)
    .sort((a, b) => (a.endDate! < b.endDate! ? -1 : a.endDate! > b.endDate! ? 1 : a.id - b.id));
  const ultimos = await pagosQuery(db).orderBy(desc(payments.createdAt)).limit(5);
  return {
    alDia: cuenta('al_dia'),
    porVencer: cuenta('por_vencer'),
    vencidas: cuenta('vencida'),
    sinMembresia: cuenta('sin_membresia'),
    cobradoMes: await totalAprobadoDelMes(db, tz, today.slice(0, 7)),
    proximos,
    ultimosPagos: ultimos.map(toPago),
  };
}
