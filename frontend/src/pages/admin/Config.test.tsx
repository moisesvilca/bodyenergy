import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Config from './Config'

function renderConfig() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <Config />
    </QueryClientProvider>,
  )
}

describe('Config: apariencia', () => {
  beforeEach(() => {
    localStorage.clear()
    document.documentElement.className = ''
    document.head.innerHTML = '<meta name="theme-color" content="#FF3030" />'
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}', { status: 200 })))
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: false,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }))
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('sin nada guardado está seleccionado "Según el celular"', () => {
    renderConfig()
    expect(screen.getByRole('radio', { name: 'Según el celular' })).toBeChecked()
    expect(screen.getByRole('radio', { name: 'Oscuro' })).not.toBeChecked()
    expect(screen.getByRole('radio', { name: 'Claro' })).not.toBeChecked()
  })

  it('al elegir Oscuro se aplica y se guarda', async () => {
    renderConfig()
    await userEvent.setup().click(screen.getByRole('radio', { name: 'Oscuro' }))

    expect(document.documentElement).toHaveClass('dark')
    expect(localStorage.getItem('be_tema')).toBe('oscuro')
    expect(screen.getByRole('radio', { name: 'Oscuro' })).toBeChecked()
    expect(screen.getByRole('radio', { name: 'Según el celular' })).not.toBeChecked()
  })

  it('el grupo se llama "Tema" y la opción elegida muestra un ✓', () => {
    renderConfig()
    expect(screen.getByRole('group', { name: 'Tema' })).toBeInTheDocument()
    expect(screen.getByText('✓')).toBeInTheDocument()
  })
})
