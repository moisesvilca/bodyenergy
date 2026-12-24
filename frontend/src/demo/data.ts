import type { Estado, PagoEstado, PagoMetodo } from '@bodyenergy/shared'

// Datos de ejemplo del modo demo. Fechas de calendario como `YYYY-MM-DD`, sin `new Date(string)`.

export interface DemoPlan {
  id: number
  name: string
  price: number
  durationDays: number
  isActive: boolean
}

export interface DemoStudent {
  id: number
  firstName: string
  lastName: string
  dni: string
  email: string | null
  phone: string | null
  planId: number
  isActive: boolean
  endDate: string | null
}

export interface DemoPayment {
  id: string
  studentId: number
  planId: number
  amount: number
  method: PagoMetodo
  status: PagoEstado
  createdAt: string
  approvedAt: string | null
}

export interface DemoDb {
  plans: DemoPlan[]
  students: DemoStudent[]
  payments: DemoPayment[]
  nextPlanId: number
  nextStudentId: number
}

const ZONA = 'America/Argentina/Cordoba'
const partesFecha = new Intl.DateTimeFormat('en-CA', {
  timeZone: ZONA,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

/** uuid v4. `crypto.randomUUID` solo existe en contextos seguros (la demo puede abrirse por http en la LAN). */
export function newId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  const b = crypto.getRandomValues(new Uint8Array(16))
  b[6] = (b[6] & 0x0f) | 0x40
  b[8] = (b[8] & 0x3f) | 0x80
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

/** Hoy como `YYYY-MM-DD` en la zona del gimnasio. */
export function todayLocal(now: Date = new Date()): string {
  return partesFecha.format(now)
}

/** Suma (o resta) días a una fecha `YYYY-MM-DD`, en aritmética UTC pura. */
export function addDays(fecha: string, dias: number): string {
  const [a, m, d] = fecha.split('-').map(Number)
  return new Date(Date.UTC(a, m - 1, d + dias)).toISOString().slice(0, 10)
}

/** `endDate` es inclusivo; "por vencer" desde 3 días antes. */
export function estadoDe(endDate: string | null, today: string): Estado {
  if (!endDate) return 'sin_membresia'
  if (endDate < today) return 'vencida'
  return endDate <= addDays(today, 3) ? 'por_vencer' : 'al_dia'
}

/** Mediodía local (UTC-3) del día dado, como datetime ISO con `Z`. */
export const isoDelDia = (fecha: string, hora = 12, minuto = 0): string =>
  `${fecha}T${String(hora + 3).padStart(2, '0')}:${String(minuto).padStart(2, '0')}:00.000Z`

export function createSeed(today: string): DemoDb {
  const plans: DemoPlan[] = [
    { id: 1, name: 'Mensual', price: 25000, durationDays: 30, isActive: true },
    { id: 2, name: 'Trimestral', price: 68000, durationDays: 90, isActive: true },
    { id: 3, name: 'Pase libre', price: 32000, durationDays: 30, isActive: false },
  ]

  // [nombre, apellido, dni, plan, vencimiento relativo a hoy (null = sin membresía)]
  const filas: [string, string, string, number, number | null][] = [
    ['María José', 'Gómez', '30123456', 1, 2],
    ['Lucía', 'Fernández', '35222111', 1, 15],
    ['Camila', 'Rodríguez', '38444555', 2, 40],
    ['Sofía', 'Martínez', '36777888', 1, 20],
    ['Valentina', 'López', '40111222', 2, 60],
    ['Agustina', 'Sosa', '37999000', 1, 0],
    ['Florencia', 'Acosta', '34555666', 1, 1],
    ['Julieta', 'Benítez', '39333444', 2, -5],
    ['Rocío', 'Pereyra', '33888999', 1, -12],
    ['Carolina', 'Díaz', '41222333', 1, null],
  ]

  const students: DemoStudent[] = filas.map(([firstName, lastName, dni, planId, rel], i) => ({
    id: i + 1,
    firstName,
    lastName,
    dni,
    email: `${firstName.normalize('NFD').replace(/[̀-ͯ\s]/g, '').toLowerCase()}@ejemplo.com`,
    phone: `351${5000000 + i * 1111}`,
    planId,
    isActive: true,
    endDate: rel === null ? null : addDays(today, rel),
  }))

  const mes = today.slice(0, 8)
  const dia = (n: number) => `${mes}${String(Math.min(n, Number(today.slice(8)))).padStart(2, '0')}`
  const precio = (planId: number) => plans.find((p) => p.id === planId)!.price
  // [alumna, método, estado, día del mes, hora]
  const pagos: [number, PagoMetodo, PagoEstado, number, number][] = [
    [2, 'mercadopago', 'aprobado', 1, 10],
    [3, 'transferencia', 'aprobado', 2, 11],
    [4, 'mercadopago', 'aprobado', 3, 9],
    [5, 'efectivo', 'aprobado', 4, 18],
    [2, 'mercadopago', 'rechazado', 5, 10],
    [6, 'efectivo', 'aprobado', 6, 15],
    [7, 'mercadopago', 'aprobado', 8, 17],
    [8, 'mercadopago', 'pendiente', 9, 19],
  ]
  const payments: DemoPayment[] = pagos.map(([studentId, method, status, d, hora]) => {
    const createdAt = isoDelDia(dia(d), hora)
    const planId = students[studentId - 1].planId
    return {
      id: newId(),
      studentId,
      planId,
      amount: precio(planId),
      method,
      status,
      createdAt,
      approvedAt: status === 'aprobado' ? createdAt : null,
    }
  })

  return { plans, students, payments, nextPlanId: 4, nextStudentId: students.length + 1 }
}
