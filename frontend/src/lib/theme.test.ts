import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getTema, iniciarTema, resolverTema, setTema } from './theme'

let oscuroDelSistema = false
let oyentes: Array<() => void> = []

function simularSistema(oscuro: boolean) {
  oscuroDelSistema = oscuro
  oyentes.forEach((f) => f())
}

beforeEach(() => {
  localStorage.clear()
  document.documentElement.className = ''
  document.head.innerHTML = '<meta name="theme-color" content="#FF3030" />'
  oscuroDelSistema = false
  oyentes = []
  vi.stubGlobal('matchMedia', (query: string) => ({
    get matches() {
      return oscuroDelSistema
    },
    media: query,
    addEventListener: (_: string, f: () => void) => oyentes.push(f),
    removeEventListener: (_: string, f: () => void) => {
      oyentes = oyentes.filter((o) => o !== f)
    },
  }))
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const meta = () => document.querySelector('meta[name="theme-color"]')!.getAttribute('content')
const esOscuro = () => document.documentElement.classList.contains('dark')

describe('resolverTema', () => {
  it('resuelve según la preferencia y el sistema', () => {
    expect(resolverTema('sistema', true)).toBe('oscuro')
    expect(resolverTema('sistema', false)).toBe('claro')
    expect(resolverTema('claro', true)).toBe('claro')
    expect(resolverTema('oscuro', false)).toBe('oscuro')
  })
})

describe('getTema', () => {
  it('sin nada guardado es sistema', () => {
    expect(getTema()).toBe('sistema')
  })

  it('un valor inválido cae en sistema', () => {
    localStorage.setItem('be_tema', 'violeta')
    expect(getTema()).toBe('sistema')
  })

  it('si localStorage lanza un error cae en sistema', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('inaccesible')
    })
    expect(getTema()).toBe('sistema')
  })
})

describe('setTema', () => {
  it('guarda y aplica oscuro y después claro', () => {
    setTema('oscuro')
    expect(localStorage.getItem('be_tema')).toBe('oscuro')
    expect(esOscuro()).toBe(true)
    expect(meta()).toBe('#121212')

    setTema('claro')
    expect(esOscuro()).toBe(false)
    expect(meta()).toBe('#FF3030')
  })

  it('si no puede guardar, ignora el error', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('inaccesible')
    })
    expect(() => setTema('oscuro')).not.toThrow()
  })
})

describe('iniciarTema', () => {
  it('en sistema sigue en vivo los cambios del celular', () => {
    const parar = iniciarTema()
    expect(esOscuro()).toBe(false)
    simularSistema(true)
    expect(esOscuro()).toBe(true)
    parar()
    expect(oyentes).toHaveLength(0)
  })

  it('si matchMedia solo tiene addListener (Safari viejo) igual sigue los cambios', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      get matches() {
        return oscuroDelSistema
      },
      media: query,
      addListener: (f: () => void) => oyentes.push(f),
      removeListener: (f: () => void) => {
        oyentes = oyentes.filter((o) => o !== f)
      },
    }))
    const parar = iniciarTema()
    expect(esOscuro()).toBe(false)
    simularSistema(true)
    expect(esOscuro()).toBe(true)
    parar()
    expect(oyentes).toHaveLength(0)
  })

  it('con tema claro ignora al sistema', () => {
    localStorage.setItem('be_tema', 'claro')
    iniciarTema()
    simularSistema(true)
    expect(esOscuro()).toBe(false)
  })
})
