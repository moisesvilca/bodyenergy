import { eq } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { payments } from '../db/schema.js';
import { normalizeDni } from '../domain/dni.js';
import { HttpError } from '../errors.js';
import type { MercadoPagoGateway } from '../integrations/types.js';
import { findActiveStudentByDni } from './students.js';

/**
 * Crea el pago `pendiente` y la preferencia de Checkout Pro.
 * El plan y el monto salen siempre de la alumna en la base, nunca del request.
 */
export async function startPayment(
  deps: { db: Db; mp: MercadoPagoGateway },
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
  } catch {
    await deps.db.update(payments).set({ status: 'cancelado' }).where(eq(payments.id, payment!.id));
    throw new HttpError(502, 'No pudimos conectar con Mercado Pago. Probá de nuevo.');
  }
}
