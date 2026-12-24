const pesos = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 0 })

/** Pesos enteros: `25000` → `$25.000`. */
export function formatARS(n: number): string {
  return `$${pesos.format(n)}`
}

/** Fecha de calendario `YYYY-MM-DD` → `DD/MM/YYYY`. Sin `new Date`, para no correrla un día. */
export function formatFecha(f: string): string {
  const [anio, mes, dia] = f.split('-')
  return `${dia}/${mes}/${anio}`
}
