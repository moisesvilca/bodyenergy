import { useState } from 'react'

export type Tema = 'claro' | 'oscuro' | 'sistema'

const CLAVE = 'be_tema'
const CONSULTA_OSCURO = '(prefers-color-scheme: dark)'

export function getTema(): Tema {
  try {
    const valor = localStorage.getItem(CLAVE)
    return valor === 'claro' || valor === 'oscuro' || valor === 'sistema' ? valor : 'sistema'
  } catch {
    return 'sistema'
  }
}

export function resolverTema(t: Tema, prefiereOscuro: boolean): 'claro' | 'oscuro' {
  if (t === 'sistema') return prefiereOscuro ? 'oscuro' : 'claro'
  return t
}

function sistemaEsOscuro(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia(CONSULTA_OSCURO).matches
}

export function aplicarTema(): void {
  const oscuro = resolverTema(getTema(), sistemaEsOscuro()) === 'oscuro'
  document.documentElement.classList.toggle('dark', oscuro)
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', oscuro ? '#121212' : '#FF3030')
}

export function setTema(t: Tema): void {
  try {
    localStorage.setItem(CLAVE, t)
  } catch {
    // Sin almacenamiento disponible (modo privado): no se guarda la preferencia.
  }
  aplicarTema()
}

/** Aplica el tema y sigue los cambios del celular. Devuelve la función para dejar de seguirlos. */
export function iniciarTema(): () => void {
  aplicarTema()
  if (typeof window.matchMedia !== 'function') return () => {}
  const mq = window.matchMedia(CONSULTA_OSCURO)
  if (typeof mq.addEventListener === 'function') {
    mq.addEventListener('change', aplicarTema)
    return () => mq.removeEventListener('change', aplicarTema)
  }
  // Safari anterior a iOS 14 solo tiene la API vieja.
  mq.addListener(aplicarTema)
  return () => mq.removeListener(aplicarTema)
}

export function useTema(): [Tema, (t: Tema) => void] {
  const [tema, setEstado] = useState<Tema>(getTema)
  const cambiar = (t: Tema) => {
    setTema(t)
    setEstado(t)
  }
  return [tema, cambiar]
}
