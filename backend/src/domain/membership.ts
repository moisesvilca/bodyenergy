import type { Estado } from '@bodyenergy/shared';
import { addDays, diffDays } from './dates.js';

/** Días de anticipación en los que una membresía pasa a "por vencer". */
const DIAS_POR_VENCER = 3;

/** endDate es el último día válido (inclusive): nuevo = max(hoy, actual) + duración. */
export function renewEndDate(currentEnd: string | null, today: string, durationDays: number): string {
  const base = currentEnd !== null && currentEnd > today ? currentEnd : today;
  return addDays(base, durationDays);
}

export function membershipStatus(endDate: string | null, today: string): Estado {
  if (endDate === null) return 'sin_membresia';
  const dias = diffDays(endDate, today);
  if (dias < 0) return 'vencida';
  if (dias <= DIAS_POR_VENCER) return 'por_vencer';
  return 'al_dia';
}

/** Recordatorio que corresponde enviar hoy: 3 días antes, el día del vencimiento y 1 día después. */
export function reminderTypeFor(
  endDate: string,
  today: string,
): 'por_vencer' | 'vence_hoy' | 'vencida' | null {
  const dias = diffDays(endDate, today);
  if (dias === DIAS_POR_VENCER) return 'por_vencer';
  if (dias === 0) return 'vence_hoy';
  if (dias === -1) return 'vencida';
  return null;
}
