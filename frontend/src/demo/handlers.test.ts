import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { iniciarPagoResponseSchema } from '@bodyenergy/shared'
import { newId } from './data'
import { demoFetch, resetDemo } from './handlers'

const json = (body: unknown): RequestInit => ({ method: 'POST', body: JSON.stringify(body) })
const admin: RequestInit = { headers: { Authorization: 'Bearer demo' } }
const adminPost = (body: unknown): RequestInit => ({ ...json(body), headers: { Authorization: 'Bearer demo' } })

async function call(path: string, init?: RequestInit) {
  const res = await demoFetch(path, init)
  return { status: res.status, body: await res.json().catch(() => null) }
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2027-01-10T12:00:00-03:00'))
  localStorage.clear()
  resetDemo()
})

afterEach(() => {
  vi.useRealTimers()
})

describe('demoFetch', () => {
  it('consulta la membresía de María con el DNI tipeado con puntos', async () => {
    const { status, body } = await call('/public/membresia', json({ documento: '30.123.456' }))
    expect(status).toBe(200)
    expect(body).toEqual({
      firstName: 'María',
      planName: 'Mensual',
      price: 25000,
      endDate: '2027-01-12',
      estado: 'por_vencer',
    })
  })

  it('da 404 con un DNI inexistente y 400 con uno inválido', async () => {
    expect(await call('/public/membresia', json({ documento: '11111111' }))).toEqual({
      status: 404,
      body: { error: 'No encontramos ese DNI' },
    })
    const malo = await call('/public/membresia', json({ documento: 'abc' }))
    expect(malo.status).toBe(400)
    expect(malo.body).toEqual({ error: 'DNI inválido' })
  })

  it('iniciar pago aprueba en el acto y renueva desde el vencimiento', async () => {
    const { body } = await call('/pagos/iniciar', json({ documento: '30123456' }))
    expect(iniciarPagoResponseSchema.parse(body).checkoutUrl.endsWith('/pago/exito')).toBe(true)
    const despues = await call('/public/membresia', json({ documento: '30123456' }))
    expect(despues.body.endDate).toBe('2027-02-11')
    expect(despues.body.estado).toBe('al_dia')
  })

  it('el resumen cuenta alumnas por estado', async () => {
    const { status, body } = await call('/admin/resumen', admin)
    expect(status).toBe(200)
    expect(body).toMatchObject({ alDia: 4, porVencer: 3, vencidas: 2, sinMembresia: 1 })
    expect(body.ultimosPagos.length).toBeLessThanOrEqual(5)
  })

  it('rechaza el alta con un DNI repetido con 409', async () => {
    const { status, body } = await call(
      '/admin/alumnas',
      adminPost({
        firstName: 'Otra',
        lastName: 'Persona',
        dni: '30.123.456',
        email: '',
        phone: '',
        planId: 1,
        endDate: null,
      }),
    )
    expect(status).toBe(409)
    expect(body).toEqual({ error: 'Ya existe una alumna con ese DNI' })
  })

  it('exige sesión en /admin y da 404 en rutas desconocidas', async () => {
    expect(await call('/admin/resumen')).toEqual({ status: 401, body: { error: 'Sesión vencida' } })
    expect(await call('/nada')).toEqual({ status: 404, body: { error: 'No encontrado' } })
  })

  it('login acepta cualquier credencial', async () => {
    const { body } = await call('/auth/login', json({ email: 'a@b.com', password: 'x' }))
    expect(body).toEqual({ token: 'demo' })
  })

  it('filtra alumnas por búsqueda y excluye inactivas', async () => {
    const { body } = await call('/admin/alumnas?q=gómez', admin)
    expect(body.map((a: { dni: string }) => a.dni)).toContain('30123456')
    const lista = await call('/admin/alumnas', admin)
    const apellidos = lista.body.map((a: { lastName: string }) => a.lastName)
    expect(apellidos).toEqual([...apellidos].sort((a: string, b: string) => a.localeCompare(b, 'es')))
  })

  it('la consulta pública devuelve solo la primera palabra del nombre', async () => {
    const alta = await call(
      '/admin/alumnas',
      adminPost({ firstName: 'Ana Paula', lastName: 'Ruiz', dni: '28111222', email: null, phone: null, planId: 1, endDate: null }),
    )
    expect(alta.status).toBe(201)
    const { body } = await call('/public/membresia', json({ documento: '28111222' }))
    expect(body.firstName).toBe('Ana')
  })

  it('newId genera un uuid v4 aun sin crypto.randomUUID', () => {
    const original = crypto.randomUUID
    Object.defineProperty(crypto, 'randomUUID', { value: undefined, configurable: true })
    try {
      expect(newId()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
    } finally {
      Object.defineProperty(crypto, 'randomUUID', { value: original, configurable: true })
    }
  })

  it('da de baja y registra un pago manual', async () => {
    const lista = await call('/admin/alumnas', admin)
    const maria = lista.body.find((a: { dni: string }) => a.dni === '30123456')
    const manual = await call('/admin/pagos/manual', adminPost({ studentId: maria.id, method: 'efectivo' }))
    expect(manual.body).toEqual({ endDate: '2027-02-11' })
    const pagos = await call('/admin/pagos?mes=2027-01', admin)
    expect(pagos.body.pagos[0]).toMatchObject({ studentId: maria.id, method: 'efectivo', amount: 25000 })

    await call(`/admin/alumnas/${maria.id}`, {
      method: 'PUT',
      headers: { Authorization: 'Bearer demo' },
      body: JSON.stringify({ ...maria, email: '', phone: '', isActive: false }),
    })
    const tras = await call('/public/membresia', json({ documento: '30123456' }))
    expect(tras.status).toBe(404)
  })

  it('con un estado elegido se ignoran las inactivas y el pago manual a una inactiva da 404', async () => {
    const lista = await call('/admin/alumnas', admin)
    const maria = lista.body.find((a: { dni: string }) => a.dni === '30123456')
    await call(`/admin/alumnas/${maria.id}`, {
      method: 'PUT',
      headers: { Authorization: 'Bearer demo' },
      body: JSON.stringify({ ...maria, email: '', phone: '', isActive: false, endDate: null }),
    })
    const conInactivas = await call('/admin/alumnas?incluirInactivas=1', admin)
    expect(conInactivas.body.some((a: { id: number }) => a.id === maria.id)).toBe(true)
    const conEstado = await call('/admin/alumnas?incluirInactivas=1&estado=por_vencer', admin)
    expect(conEstado.body.some((a: { id: number }) => a.id === maria.id)).toBe(false)

    const manual = await call('/admin/pagos/manual', adminPost({ studentId: maria.id, method: 'efectivo' }))
    expect(manual).toEqual({ status: 404, body: { error: 'No encontramos esa alumna' } })
  })

  it('crea planes y valida el plan de una alumna', async () => {
    const plan = await call('/admin/planes', adminPost({ name: 'Semestral', price: 120000, durationDays: 180 }))
    expect(plan.status).toBe(201)
    const mala = await call(
      '/admin/alumnas',
      adminPost({ firstName: 'A', lastName: 'B', dni: '22333444', email: null, phone: null, planId: 999, endDate: null }),
    )
    expect(mala).toEqual({ status: 400, body: { error: 'Plan inexistente' } })
    const rota = await call('/admin/alumnas', adminPost({ firstName: '' }))
    expect(rota).toEqual({ status: 400, body: { error: 'Datos inválidos' } })
  })
})
