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

const TZ = 'America/Argentina/Cordoba'
const fechaAR = new Intl.DateTimeFormat('es-AR', { timeZone: TZ, day: '2-digit', month: '2-digit', year: 'numeric' })
const mesAR = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit' })

/** Instante ISO (UTC) → `DD/MM/YYYY` en la zona horaria del gimnasio. */
export function formatFechaISO(iso: string): string {
  return fechaAR.format(new Date(iso))
}

/** Mes actual `YYYY-MM` en la zona horaria del gimnasio. */
export function mesActual(ahora: Date = new Date()): string {
  const partes = mesAR.formatToParts(ahora)
  const get = (t: string) => partes.find((p) => p.type === t)?.value ?? ''
  return `${get('year')}-${get('month')}`
}
