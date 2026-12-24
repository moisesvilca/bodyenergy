import type { PagoEstado } from '@bodyenergy/shared'

export const PAGO_ESTADOS: Record<PagoEstado, { texto: string; clase: string }> = {
  aprobado: { texto: 'Aprobado', clase: 'bg-green-100 text-green-800' },
  pendiente: { texto: 'Pendiente', clase: 'bg-amber-100 text-amber-800' },
  rechazado: { texto: 'Rechazado', clase: 'bg-stone-200 text-stone-700' },
  cancelado: { texto: 'Cancelado', clase: 'bg-stone-200 text-stone-700' },
  devuelto: { texto: 'Devuelto', clase: 'bg-stone-200 text-stone-700' },
}
