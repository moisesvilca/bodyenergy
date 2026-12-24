import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError, api, setUnauthorizedHandler } from './api'

function respuesta(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

describe('api', () => {
  const handler = vi.fn()

  beforeEach(() => {
    localStorage.clear()
    handler.mockReset()
    setUnauthorizedHandler(handler)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('lanza ApiError con el status y el mensaje del servidor', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(respuesta(404, { error: 'No encontramos ese DNI' })))
    const error = await api('/public/membresia').catch((e: unknown) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect((error as ApiError).status).toBe(404)
    expect((error as ApiError).message).toBe('No encontramos ese DNI')
  })

  it('informa "Error de conexión" si falla la red', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
    await expect(api('/admin/resumen')).rejects.toThrow('Error de conexión')
  })

  it('en un 401 fuera del login borra el token y llama al handler', async () => {
    localStorage.setItem('be_token', 'abc')
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(respuesta(401, { error: 'No autorizado' })))
    await expect(api('/admin/resumen')).rejects.toBeInstanceOf(ApiError)
    expect(localStorage.getItem('be_token')).toBeNull()
    expect(handler).toHaveBeenCalledTimes(1)
  })

  it('solo manda Content-Type cuando hay body', async () => {
    const fetchMock = vi.fn().mockImplementation(async () => respuesta(200, {}))
    vi.stubGlobal('fetch', fetchMock)
    await api('/admin/telegram/prueba', { method: 'POST' })
    await api('/admin/planes', { method: 'POST', body: JSON.stringify({ a: 1 }) })
    const sin = fetchMock.mock.calls[0][1] as RequestInit
    const con = fetchMock.mock.calls[1][1] as RequestInit
    expect((sin.headers as Record<string, string>)['Content-Type']).toBeUndefined()
    expect((con.headers as Record<string, string>)['Content-Type']).toBe('application/json')
  })

  it('en un 401 del login no llama al handler', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(respuesta(401, { error: 'Credenciales inválidas' })))
    await expect(api('/auth/login', { method: 'POST' })).rejects.toThrow('Credenciales inválidas')
    expect(handler).not.toHaveBeenCalled()
  })
})
