import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { redirectTo } from '../../lib/navigation'
import Pagar from './Pagar'
import Resultado from './Resultado'

vi.mock('../../lib/navigation')

function respuesta(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

const membresia = {
  firstName: 'María',
  planName: 'Mensual',
  price: 25000,
  endDate: '2027-01-13',
  estado: 'por_vencer',
}

function renderPagar() {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <Pagar />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

async function buscar(dni: string) {
  const user = userEvent.setup()
  await user.type(screen.getByLabelText('Tu DNI'), dni)
  await user.click(screen.getByRole('button', { name: 'Buscar' }))
  return user
}

describe('Pagar', () => {
  beforeEach(() => {
    vi.mocked(redirectTo).mockReset()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('muestra la tarjeta con los datos de la alumna', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(respuesta(200, membresia)))
    renderPagar()
    await buscar('30.123.456')

    expect(await screen.findByText('¡Hola, María!')).toBeInTheDocument()
    expect(screen.getByText('Plan Mensual')).toBeInTheDocument()
    expect(screen.getByText('$25.000')).toBeInTheDocument()
    expect(screen.getByText('Vence el 13/01/2027')).toBeInTheDocument()
    expect(screen.getByText('Por vencer')).toBeInTheDocument()
  })

  it('avisa cuando no encuentra el DNI (404)', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(respuesta(404, { error: 'No encontrada' })))
    renderPagar()
    await buscar('30123456')

    expect(await screen.findByText('No encontramos ese DNI. Consultá en el gimnasio.')).toBeInTheDocument()
  })

  it('muestra el mensaje de DNI inválido (400) y el de demasiados intentos (429)', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(respuesta(400, { error: 'x' }))
      .mockResolvedValueOnce(respuesta(429, { error: 'x' }))
    vi.stubGlobal('fetch', fetchMock)
    renderPagar()
    const user = await buscar('123')
    expect(await screen.findByText('Revisá el DNI: tienen que ser 7 u 8 números.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Buscar' }))
    expect(await screen.findByText('Demasiados intentos. Esperá un minuto y probá de nuevo.')).toBeInTheDocument()
  })

  it('muestra el mensaje de conexión ante otros errores', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
    renderPagar()
    await buscar('30123456')

    expect(await screen.findByText('No pudimos conectarnos. Probá de nuevo.')).toBeInTheDocument()
  })

  it('sin membresía activa muestra el aviso en lugar del vencimiento', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(respuesta(200, { ...membresia, endDate: null, estado: 'sin_membresia' })),
    )
    renderPagar()
    await buscar('30123456')

    expect(await screen.findByText('Todavía no tenés una membresía activa')).toBeInTheDocument()
  })

  it('oculta la tarjeta si cambia el DNI', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(respuesta(200, membresia)))
    renderPagar()
    const user = await buscar('30123456')
    await screen.findByText('¡Hola, María!')

    await user.type(screen.getByLabelText('Tu DNI'), '9')
    expect(screen.queryByText('¡Hola, María!')).not.toBeInTheDocument()
  })

  it('al pagar llama a /api/pagos/iniciar y redirige al checkout', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(respuesta(200, membresia))
      .mockResolvedValueOnce(respuesta(200, { checkoutUrl: 'https://mp.test/x' }))
    vi.stubGlobal('fetch', fetchMock)
    renderPagar()
    const user = await buscar('30.123.456')
    await user.click(await screen.findByRole('button', { name: 'Pagar con Mercado Pago' }))

    await waitFor(() => expect(redirectTo).toHaveBeenCalledWith('https://mp.test/x'))
    const [url, init] = fetchMock.mock.calls[1] as [string, RequestInit]
    expect(url).toBe('/api/pagos/iniciar')
    expect(init.body).toBe('{"documento":"30.123.456"}')
  })
})

describe('Resultado', () => {
  it.each([
    ['exito', '¡Listo! Ya recargaste tu energía 💪', 'Tu membresía se actualiza en unos instantes.'],
    ['pendiente', 'Pago pendiente', 'Te avisamos cuando Mercado Pago lo acredite.'],
    ['error', 'No se pudo completar el pago', 'Podés intentarlo de nuevo.'],
  ] as const)('%s muestra título, cuerpo y Volver', (estado, titulo, cuerpo) => {
    render(
      <MemoryRouter>
        <Resultado estado={estado} />
      </MemoryRouter>,
    )
    expect(screen.getByRole('heading', { name: titulo })).toBeInTheDocument()
    expect(screen.getByText(cuerpo)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Volver' })).toHaveAttribute('href', '/pagar')
  })
})
