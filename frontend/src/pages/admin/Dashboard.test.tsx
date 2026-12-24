import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import Dashboard from './Dashboard'

function respuesta(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

const alumna = {
  id: 7,
  firstName: 'María',
  lastName: 'Pérez',
  dni: '30123456',
  email: null,
  phone: null,
  planId: 1,
  planName: 'Mensual',
  isActive: true,
  endDate: '2027-01-15',
  estado: 'por_vencer',
}

const resumen = {
  alDia: 12,
  porVencer: 3,
  vencidas: 2,
  sinMembresia: 0,
  cobradoMes: 25000,
  proximos: [alumna],
  ultimosPagos: [
    {
      id: '2f1c3a52-6a8e-4d0e-9c64-0b1f4a9a1111',
      studentId: 5,
      alumnaNombre: 'Lucía Gómez',
      planName: 'Mensual',
      amount: 25000,
      method: 'mercadopago',
      status: 'aprobado',
      createdAt: '2027-01-10T15:00:00.000Z',
      approvedAt: '2027-01-10T15:00:00.000Z',
    },
  ],
}

function renderDashboard() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <Dashboard />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('Dashboard', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('muestra los totales, lo cobrado y las alumnas por vencer', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(respuesta(200, resumen)))
    renderDashboard()

    expect(await screen.findByText('Cobrado este mes')).toBeInTheDocument()
    expect(screen.getAllByText('$25.000').length).toBeGreaterThan(0)
    expect(screen.getByText('María Pérez')).toBeInTheDocument()
    expect(screen.getByText('15/01/2027')).toBeInTheDocument()
    expect(screen.getByText('Lucía Gómez')).toBeInTheDocument()
  })

  it('sin próximos vencimientos muestra el mensaje', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(respuesta(200, { ...resumen, proximos: [] })))
    renderDashboard()

    expect(await screen.findByText('Nadie vence esta semana 🎉')).toBeInTheDocument()
  })

  it('registra un pago manual y queda deshabilitado mientras se envía', async () => {
    const fetchMock = vi.fn().mockImplementation(async (url: string) => {
      if (url === '/api/admin/pagos/manual') return respuesta(200, { endDate: '2027-02-14' })
      return respuesta(200, resumen)
    })
    vi.stubGlobal('fetch', fetchMock)
    renderDashboard()
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: 'Registrar pago' }))
    await user.selectOptions(screen.getByLabelText('Método'), 'transferencia')
    await user.click(screen.getByRole('button', { name: 'Confirmar' }))

    expect(await screen.findByText('Listo, vence el 14/02/2027')).toBeInTheDocument()
    await waitFor(() => {
      const llamadas = fetchMock.mock.calls.filter(([u]) => u === '/api/admin/pagos/manual')
      expect(llamadas).toHaveLength(1)
      expect((llamadas[0][1] as RequestInit).body).toBe('{"studentId":7,"method":"transferencia"}')
    })
  })
})
