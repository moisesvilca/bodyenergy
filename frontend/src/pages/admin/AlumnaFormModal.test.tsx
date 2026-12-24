import type { Alumna } from '@bodyenergy/shared'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import AlumnaFormModal from './AlumnaFormModal'

function respuesta(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

const alumna: Alumna = {
  id: 7,
  firstName: 'María',
  lastName: 'Pérez',
  dni: '30123456',
  email: null,
  phone: null,
  planId: 1,
  planName: 'Mensual',
  isActive: true,
  endDate: '2027-01-05',
  estado: 'por_vencer',
}

const planes = [{ id: 1, name: 'Mensual', price: 25000, durationDays: 30, isActive: true }]

describe('AlumnaFormModal', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('después de registrar un pago, Guardar conserva el nuevo vencimiento', async () => {
    const fetchMock = vi.fn().mockImplementation(async (url: string) => {
      if (url === '/api/admin/pagos/manual') return respuesta(200, { endDate: '2027-02-09' })
      if (url === '/api/admin/alumnas/7') return respuesta(200, alumna)
      return respuesta(200, planes)
    })
    vi.stubGlobal('fetch', fetchMock)
    const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
    render(
      <QueryClientProvider client={client}>
        <AlumnaFormModal alumna={alumna} onCerrar={() => {}} />
      </QueryClientProvider>,
    )
    const user = userEvent.setup()

    await user.click(screen.getByRole('button', { name: 'Registrar pago' }))
    const dialogo = screen.getByRole('dialog', { name: 'Registrar pago' })
    await user.click(within(dialogo).getByRole('button', { name: 'Confirmar' }))
    expect(await screen.findByText('Listo, vence el 09/02/2027')).toBeInTheDocument()
    await user.click(within(dialogo).getByRole('button', { name: 'Cerrar' }))

    expect(screen.getByLabelText('Vence el')).toHaveValue('2027-02-09')
    await user.click(screen.getByRole('button', { name: 'Guardar' }))

    await waitFor(() => {
      const put = fetchMock.mock.calls.find(([u, init]) => u === '/api/admin/alumnas/7' && init?.method === 'PUT')
      expect(put).toBeDefined()
      expect(JSON.parse((put![1] as RequestInit).body as string).endDate).toBe('2027-02-09')
    })
  })
})
