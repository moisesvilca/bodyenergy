import type { Alumna, AlumnaInput, Estado } from '@bodyenergy/shared';
import { and, asc, eq, ilike, or } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { memberships, plans, students } from '../db/schema.js';
import { normalizeDni } from '../domain/dni.js';
import { HttpError } from '../errors.js';
import { membershipStatus } from '../domain/membership.js';

export interface StudentFilters {
  estado?: Estado;
  q?: string;
  incluirInactivas?: boolean;
}

const alumnaColumns = {
  id: students.id,
  firstName: students.firstName,
  lastName: students.lastName,
  dni: students.dni,
  email: students.email,
  phone: students.phone,
  planId: students.planId,
  planName: plans.name,
  isActive: students.isActive,
  endDate: memberships.endDate,
};

function baseQuery(db: Db) {
  return db
    .select(alumnaColumns)
    .from(students)
    .innerJoin(plans, eq(students.planId, plans.id))
    .leftJoin(memberships, eq(memberships.studentId, students.id));
}

function toAlumna(row: Omit<Alumna, 'estado'>, today: string): Alumna {
  return { ...row, estado: membershipStatus(row.endDate, today) };
}

/** Con `estado` se filtra después de calcular el estado y solo salen las activas. */
export async function listStudents(db: Db, today: string, filtros: StudentFilters = {}): Promise<Alumna[]> {
  const conds = [];
  if (filtros.estado || !filtros.incluirInactivas) conds.push(eq(students.isActive, true));
  const q = filtros.q?.trim();
  if (q) {
    // Se escapan los comodines de LIKE para que la búsqueda sea literal.
    const patron = `%${q.replace(/[\\%_]/g, '\\$&')}%`;
    conds.push(
      or(ilike(students.firstName, patron), ilike(students.lastName, patron), ilike(students.dni, patron))!,
    );
  }
  const rows = await baseQuery(db)
    .where(conds.length ? and(...conds) : undefined)
    .orderBy(asc(students.lastName), asc(students.firstName), asc(students.id));
  const alumnas = rows.map((r) => toAlumna(r, today));
  return filtros.estado ? alumnas.filter((a) => a.estado === filtros.estado) : alumnas;
}

export async function getStudent(db: Db, id: number, today: string): Promise<Alumna | null> {
  const [row] = await baseQuery(db).where(eq(students.id, id));
  return row ? toAlumna(row, today) : null;
}

export interface ActiveStudentLookup {
  student: typeof students.$inferSelect;
  plan: typeof plans.$inferSelect;
  membership: typeof memberships.$inferSelect | null;
}

/**
 * Busca una alumna activa por DNI (ya normalizado). El plan es el actual de la alumna
 * (`students.planId`); `memberships.planId` puede estar desactualizado.
 */
export async function findActiveStudentByDni(db: Db, dni: string): Promise<ActiveStudentLookup | null> {
  const [row] = await db
    .select({ student: students, plan: plans, membership: memberships })
    .from(students)
    .innerJoin(plans, eq(students.planId, plans.id))
    .leftJoin(memberships, eq(memberships.studentId, students.id))
    .where(and(eq(students.dni, dni), eq(students.isActive, true)));
  return row ?? null;
}

async function validate(db: Db, input: AlumnaInput, excludeId?: number): Promise<string> {
  const dni = normalizeDni(input.dni);
  if (dni === null) throw new HttpError(400, 'DNI inválido');
  const [plan] = await db.select({ id: plans.id }).from(plans).where(eq(plans.id, input.planId));
  if (!plan) throw new HttpError(400, 'Plan inexistente');
  const [dup] = await db.select({ id: students.id }).from(students).where(eq(students.dni, dni));
  if (dup && dup.id !== excludeId) throw new HttpError(409, 'Ya existe una alumna con ese DNI');
  return dni;
}

const esDniDuplicado = (e: unknown) =>
  typeof e === 'object' && e !== null && ((e as { code?: string }).code === '23505' ||
    (e as { cause?: { code?: string } }).cause?.code === '23505');

export async function createStudent(db: Db, input: AlumnaInput, today: string): Promise<Alumna> {
  const dni = await validate(db, input);
  try {
    const id = await db.transaction(async (tx) => {
      const [row] = await tx
        .insert(students)
        .values({
          firstName: input.firstName,
          lastName: input.lastName,
          dni,
          email: input.email,
          phone: input.phone,
          planId: input.planId,
          isActive: input.isActive,
        })
        .returning({ id: students.id });
      // Alta manual: la membresía se carga sin crear ningún pago.
      if (input.endDate) {
        await tx
          .insert(memberships)
          .values({ studentId: row!.id, planId: input.planId, startDate: today, endDate: input.endDate });
      }
      return row!.id;
    });
    return (await getStudent(db, id, today))!;
  } catch (e) {
    if (esDniDuplicado(e)) throw new HttpError(409, 'Ya existe una alumna con ese DNI');
    throw e;
  }
}

/** `endDate: null` deja la membresía como está. */
export async function updateStudent(db: Db, id: number, input: AlumnaInput, today: string): Promise<Alumna> {
  const [existente] = await db.select({ id: students.id }).from(students).where(eq(students.id, id));
  if (!existente) throw new HttpError(404, 'Alumna inexistente');
  const dni = await validate(db, input, id);
  try {
    await db.transaction(async (tx) => {
      await tx
        .update(students)
        .set({
          firstName: input.firstName,
          lastName: input.lastName,
          dni,
          email: input.email,
          phone: input.phone,
          planId: input.planId,
          isActive: input.isActive,
        })
        .where(eq(students.id, id));
      if (input.endDate) {
        await tx
          .insert(memberships)
          .values({ studentId: id, planId: input.planId, startDate: today, endDate: input.endDate })
          .onConflictDoUpdate({
            target: memberships.studentId,
            set: { planId: input.planId, endDate: input.endDate },
          });
      }
    });
  } catch (e) {
    if (esDniDuplicado(e)) throw new HttpError(409, 'Ya existe una alumna con ese DNI');
    throw e;
  }
  return (await getStudent(db, id, today))!;
}
