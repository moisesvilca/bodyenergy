import {
  alumnaInputSchema,
  iniciarPagoRequestSchema,
  loginRequestSchema,
  membresiaRequestSchema,
  pagoManualRequestSchema,
  planInputSchema,
  type Alumna,
  type Pago,
  type Plan,
} from '@bodyenergy/shared'
import {
  addDays,
  createSeed,
  estadoDe,
  newId,
  todayLocal,
  type DemoDb,
  type DemoPayment,
  type DemoStudent,
} from './data'

// API simulada en el navegador. Recibe el path sin `/api`, igual que `api()`.

const DB_KEY = 'be_demo_db'

class DemoError extends Error {
  status: number

  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

function loadDb(): DemoDb {
  const raw = localStorage.getItem(DB_KEY)
  if (raw) {
    try {
      return JSON.parse(raw) as DemoDb
    } catch {
      // base corrupta: se vuelve a sembrar
    }
  }
  const db = createSeed(todayLocal())
  saveDb(db)
  return db
}

const saveDb = (db: DemoDb) => localStorage.setItem(DB_KEY, JSON.stringify(db))

export function resetDemo(): void {
  localStorage.removeItem(DB_KEY)
}

const respond = (status: number, body: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })

/** Quita puntos, espacios y guiones; válido = 7 u 8 dígitos. */
function normalizarDni(documento: string): string {
  const dni = documento.replace(/[.\s-]/g, '')
  if (!/^\d{7,8}$/.test(dni)) throw new DemoError(400, 'DNI inválido')
  return dni
}

const planDe = (db: DemoDb, id: number) => db.plans.find((p) => p.id === id)

function aAlumna(db: DemoDb, s: DemoStudent, today: string): Alumna {
  return {
    id: s.id,
    firstName: s.firstName,
    lastName: s.lastName,
    dni: s.dni,
    email: s.email,
    phone: s.phone,
    planId: s.planId,
    planName: planDe(db, s.planId)?.name ?? '',
    isActive: s.isActive,
    endDate: s.endDate,
    estado: estadoDe(s.endDate, today),
  }
}

function aPago(db: DemoDb, p: DemoPayment): Pago {
  const s = db.students.find((x) => x.id === p.studentId)
  return {
    id: p.id,
    studentId: p.studentId,
    alumnaNombre: s ? `${s.firstName} ${s.lastName}` : '',
    planName: planDe(db, p.planId)?.name ?? '',
    amount: p.amount,
    method: p.method,
    status: p.status,
    createdAt: p.createdAt,
    approvedAt: p.approvedAt,
  }
}

/** Renueva con max(hoy, endDate) + duración y registra un pago aprobado. */
function renovar(db: DemoDb, s: DemoStudent, method: DemoPayment['method'], today: string): string {
  const plan = planDe(db, s.planId)
  if (!plan) throw new DemoError(400, 'Plan inexistente')
  const base = s.endDate && s.endDate > today ? s.endDate : today
  s.endDate = addDays(base, plan.durationDays)
  const ahora = new Date().toISOString()
  db.payments.push({
    id: newId(),
    studentId: s.id,
    planId: plan.id,
    amount: plan.price,
    method,
    status: 'aprobado',
    createdAt: ahora,
    approvedAt: ahora,
  })
  return s.endDate
}

const porFechaDesc = (a: DemoPayment, b: DemoPayment) => b.createdAt.localeCompare(a.createdAt)

function buscarPorDni(db: DemoDb, documento: string): DemoStudent {
  const dni = normalizarDni(documento)
  const s = db.students.find((x) => x.dni === dni && x.isActive)
  if (!s) throw new DemoError(404, 'No encontramos ese DNI')
  return s
}

function leerBody(init: RequestInit): unknown {
  try {
    return typeof init.body === 'string' ? JSON.parse(init.body) : {}
  } catch {
    throw new DemoError(400, 'Datos inválidos')
  }
}

function tieneSesion(init: RequestInit): boolean {
  const h = new Headers(init.headers)
  return h.get('Authorization') === 'Bearer demo'
}

function route(db: DemoDb, path: string, init: RequestInit): { status: number; body?: unknown; dirty?: boolean } {
  const [ruta, query = ''] = path.split('?')
  const params = new URLSearchParams(query)
  const method = (init.method ?? 'GET').toUpperCase()
  const today = todayLocal()

  if (method === 'POST' && ruta === '/auth/login') {
    loginRequestSchema.parse(leerBody(init))
    return { status: 200, body: { token: 'demo' } }
  }

  if (method === 'POST' && ruta === '/public/membresia') {
    const { documento } = membresiaRequestSchema.parse(leerBody(init))
    const s = buscarPorDni(db, documento)
    const plan = planDe(db, s.planId)
    return {
      status: 200,
      body: {
        firstName: s.firstName.trim().split(' ')[0],
        planName: plan?.name ?? '',
        price: plan?.price ?? 0,
        endDate: s.endDate,
        estado: estadoDe(s.endDate, today),
      },
    }
  }

  if (method === 'POST' && ruta === '/pagos/iniciar') {
    const { documento } = iniciarPagoRequestSchema.parse(leerBody(init))
    renovar(db, buscarPorDni(db, documento), 'mercadopago', today)
    return { status: 200, body: { checkoutUrl: `${window.location.origin}/pago/exito` }, dirty: true }
  }

  if (ruta.startsWith('/admin/')) {
    if (!tieneSesion(init)) throw new DemoError(401, 'Sesión vencida')

    if (method === 'GET' && ruta === '/admin/resumen') {
      const activas = db.students.filter((s) => s.isActive)
      const cuenta = (e: string) => activas.filter((s) => estadoDe(s.endDate, today) === e).length
      const limite = addDays(today, 7)
      const proximos = activas
        .filter((s) => s.endDate && s.endDate >= today && s.endDate <= limite)
        .sort((a, b) => a.endDate!.localeCompare(b.endDate!))
        .map((s) => aAlumna(db, s, today))
      const mes = today.slice(0, 7)
      const cobradoMes = db.payments
        .filter((p) => p.status === 'aprobado' && p.createdAt.slice(0, 7) === mes)
        .reduce((suma, p) => suma + p.amount, 0)
      return {
        status: 200,
        body: {
          alDia: cuenta('al_dia'),
          porVencer: cuenta('por_vencer'),
          vencidas: cuenta('vencida'),
          sinMembresia: cuenta('sin_membresia'),
          cobradoMes,
          proximos,
          ultimosPagos: [...db.payments].sort(porFechaDesc).slice(0, 5).map((p) => aPago(db, p)),
        },
      }
    }

    if (ruta === '/admin/alumnas' && method === 'GET') {
      const estado = params.get('estado')
      const q = (params.get('q') ?? '').trim().toLowerCase()
      const incluirInactivas = params.get('incluirInactivas') === '1'
      const lista = db.students
        // Igual que el backend: con `estado` se ignora incluirInactivas.
        .filter((s) => (incluirInactivas && !estado) || s.isActive)
        .map((s) => aAlumna(db, s, today))
        .filter((a) => !estado || a.estado === estado)
        .filter(
          (a) =>
            !q ||
            a.firstName.toLowerCase().includes(q) ||
            a.lastName.toLowerCase().includes(q) ||
            a.dni.includes(q),
        )
        .sort((a, b) => a.lastName.localeCompare(b.lastName, 'es') || a.firstName.localeCompare(b.firstName, 'es'))
      return { status: 200, body: lista }
    }

    if (ruta === '/admin/alumnas' && method === 'POST') {
      const input = alumnaInputSchema.parse(leerBody(init))
      const dni = normalizarDni(input.dni)
      if (db.students.some((s) => s.dni === dni)) throw new DemoError(409, 'Ya existe una alumna con ese DNI')
      if (!planDe(db, input.planId)) throw new DemoError(400, 'Plan inexistente')
      const s: DemoStudent = {
        id: db.nextStudentId++,
        firstName: input.firstName,
        lastName: input.lastName,
        dni,
        email: input.email,
        phone: input.phone,
        planId: input.planId,
        isActive: input.isActive,
        endDate: input.endDate,
      }
      db.students.push(s)
      return { status: 201, body: aAlumna(db, s, today), dirty: true }
    }

    const mAlumna = /^\/admin\/alumnas\/(\d+)$/.exec(ruta)
    if (mAlumna && method === 'PUT') {
      const s = db.students.find((x) => x.id === Number(mAlumna[1]))
      if (!s) throw new DemoError(404, 'No encontrado')
      const input = alumnaInputSchema.parse(leerBody(init))
      const dni = normalizarDni(input.dni)
      if (db.students.some((x) => x.dni === dni && x.id !== s.id))
        throw new DemoError(409, 'Ya existe una alumna con ese DNI')
      if (!planDe(db, input.planId)) throw new DemoError(400, 'Plan inexistente')
      Object.assign(s, {
        firstName: input.firstName,
        lastName: input.lastName,
        dni,
        email: input.email,
        phone: input.phone,
        planId: input.planId,
        isActive: input.isActive,
      })
      // endDate null deja el vencimiento como estaba
      if (input.endDate !== null) s.endDate = input.endDate
      return { status: 200, body: aAlumna(db, s, today), dirty: true }
    }

    if (ruta === '/admin/planes' && method === 'GET') {
      return { status: 200, body: db.plans satisfies Plan[] }
    }

    if (ruta === '/admin/planes' && method === 'POST') {
      const input = planInputSchema.parse(leerBody(init))
      const plan: Plan = { id: db.nextPlanId++, ...input }
      db.plans.push(plan)
      return { status: 201, body: plan, dirty: true }
    }

    const mPlan = /^\/admin\/planes\/(\d+)$/.exec(ruta)
    if (mPlan && method === 'PUT') {
      const plan = planDe(db, Number(mPlan[1]))
      if (!plan) throw new DemoError(404, 'No encontrado')
      Object.assign(plan, planInputSchema.parse(leerBody(init)))
      return { status: 200, body: plan, dirty: true }
    }

    if (ruta === '/admin/pagos' && method === 'GET') {
      const mes = params.get('mes') ?? today.slice(0, 7)
      const estado = params.get('estado')
      const delMes = db.payments.filter((p) => p.createdAt.slice(0, 7) === mes)
      const totalAprobado = delMes.filter((p) => p.status === 'aprobado').reduce((n, p) => n + p.amount, 0)
      const pagos = delMes
        .filter((p) => !estado || p.status === estado)
        .sort(porFechaDesc)
        .map((p) => aPago(db, p))
      return { status: 200, body: { pagos, totalAprobado } }
    }

    if (ruta === '/admin/pagos/manual' && method === 'POST') {
      const { studentId, method: metodo } = pagoManualRequestSchema.parse(leerBody(init))
      const s = db.students.find((x) => x.id === studentId)
      if (!s || !s.isActive) throw new DemoError(404, 'No encontramos esa alumna')
      return { status: 200, body: { endDate: renovar(db, s, metodo, today) }, dirty: true }
    }

    if (ruta === '/admin/telegram/prueba' && method === 'POST') {
      return { status: 200, body: { ok: true } }
    }
  }

  throw new DemoError(404, 'No encontrado')
}

export async function demoFetch(path: string, init: RequestInit = {}): Promise<Response> {
  try {
    const db = loadDb()
    const { status, body, dirty } = route(db, path, init)
    if (dirty) saveDb(db)
    return respond(status, body)
  } catch (e) {
    if (e instanceof DemoError) return respond(e.status, { error: e.message })
    // zod no es dependencia directa del frontend: se detecta por nombre
    if (e instanceof Error && e.name === 'ZodError') return respond(400, { error: 'Datos inválidos' })
    throw e
  }
}
