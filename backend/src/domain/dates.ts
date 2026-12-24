// Fechas de calendario como strings YYYY-MM-DD. Nunca se usa new Date('YYYY-MM-DD')
// para mostrarlas o compararlas: toda la aritmética se hace en UTC con componentes numéricos.

const MS_POR_DIA = 86_400_000;

function toUtcMs(date: string): number {
  const [y, m, d] = date.split('-').map(Number);
  return Date.UTC(y!, m! - 1, d!);
}

/** Día de calendario (YYYY-MM-DD) de `now` en la zona horaria dada. */
export function todayIn(timeZone: string, now: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

export function addDays(date: string, days: number): string {
  return new Date(toUtcMs(date) + days * MS_POR_DIA).toISOString().slice(0, 10);
}

/** a - b, en días. */
export function diffDays(a: string, b: string): number {
  return Math.round((toUtcMs(a) - toUtcMs(b)) / MS_POR_DIA);
}
