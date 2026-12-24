import type { PagoEstado } from '@bodyenergy/shared'

export const PAGO_ESTADOS: Record<PagoEstado, { texto: string; clase: string }> = {
  aprobado: { texto: 'Aprobado', clase: 'bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300' },
  pendiente: { texto: 'Pendiente', clase: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300' },
  rechazado: { texto: 'Rechazado', clase: 'bg-stone-200 text-stone-700 dark:bg-stone-800 dark:text-stone-300' },
  cancelado: { texto: 'Cancelado', clase: 'bg-stone-200 text-stone-700 dark:bg-stone-800 dark:text-stone-300' },
  devuelto: { texto: 'Devuelto', clase: 'bg-stone-200 text-stone-700 dark:bg-stone-800 dark:text-stone-300' },
}
