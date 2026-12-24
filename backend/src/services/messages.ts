/** `$25.000`: pesos enteros, sin decimales. */
export function formatARS(n: number): string {
  return `$${n.toLocaleString('es-AR', { maximumFractionDigits: 0 })}`;
}

/** `2027-02-14` → `14/02/2027`. Sin `Date`: es una fecha de calendario. */
export function formatFechaCorta(fecha: string): string {
  const [y, m, d] = fecha.split('-');
  return `${d}/${m}/${y}`;
}

export function pagoAprobadoMsg(i: {
  nombre: string;
  apellido: string;
  plan: string;
  monto: number;
  endDate: string;
  duplicado: boolean;
}): string {
  const base = `💸 Pagó ${i.nombre} ${i.apellido} · Plan ${i.plan} · ${formatARS(i.monto)} · vence ${formatFechaCorta(i.endDate)}`;
  if (!i.duplicado) return base;
  return `${base}\n⚠️ Segundo pago en 24 h: la membresía se extendió hasta ${formatFechaCorta(i.endDate)}`;
}

export function pagoDevueltoMsg(i: { nombre: string; apellido: string; monto: number }): string {
  return `⚠️ Se devolvió el pago de ${i.nombre} ${i.apellido} (${formatARS(i.monto)}). Revisá su vencimiento en el panel.`;
}
