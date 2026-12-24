import { redirectTo } from './navigation'

const TOKEN_KEY = 'be_token'

export const getToken = () => localStorage.getItem(TOKEN_KEY)
export const setToken = (token: string | null) =>
  token ? localStorage.setItem(TOKEN_KEY, token) : localStorage.removeItem(TOKEN_KEY)

export class ApiError extends Error {
  status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

let onUnauthorized: () => void = () => redirectTo('/admin/login')

/** Registra qué hacer ante un 401 fuera del login (por defecto, ir al login del panel). */
export function setUnauthorizedHandler(fn: () => void) {
  onUnauthorized = fn
}

// Todo el HTTP del frontend pasa por acá: es el único lugar donde se usa fetch.
export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getToken()
  let res: Response
  try {
    const opciones: RequestInit = {
      ...init,
      headers: {
        // Sin body no hay Content-Type: Fastify rechaza un POST vacío con ese header.
        ...(init.body !== undefined && init.body !== null ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...init.headers,
      },
    }
    if (import.meta.env.VITE_DEMO === '1') {
      // Import dinámico: la demo queda fuera del build normal.
      const { demoFetch } = await import('../demo/handlers')
      res = await demoFetch(path, opciones)
    } else {
      res = await fetch(`/api${path}`, opciones)
    }
  } catch {
    throw new ApiError(0, 'Error de conexión')
  }

  if (!res.ok) {
    if (res.status === 401 && path !== '/auth/login') {
      setToken(null)
      onUnauthorized()
    }
    const body = (await res.json().catch(() => null)) as { error?: string } | null
    throw new ApiError(res.status, body?.error ?? `Error ${res.status}`)
  }
  return res.status === 204 ? (undefined as T) : ((await res.json()) as T)
}
