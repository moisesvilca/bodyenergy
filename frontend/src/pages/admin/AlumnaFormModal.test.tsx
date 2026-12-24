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

function montar(props: { alumna?: Alumna }, fetchMock: ReturnType<typeof vi.fn>) {
  vi.stubGlobal('fetch', fetchMock)
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <AlumnaFormModal {...props} onCerrar={() => {}} />
    </QueryClientProvider>,
  )
  return userEvent.setup()
}

describe('AlumnaFormModal', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('al editar sin tocar "Vence el" manda endDate null', async () => {
    const fetchMock = vi.fn().mockImplementation(async (url: string) =>
      url === '/api/admin/alumnas/7' ? respuesta(200, alumna) : respuesta(200, planes),
    )
    const user = montar({ alumna }, fetchMock)
    await user.type(screen.getByLabelText('Teléfono'), '1155550000')
    await user.click(screen.getByRole('button', { name: 'Guardar' }))

    await waitFor(() => {
      const put = fetchMock.mock.calls.find(([u, init]) => u === '/api/admin/alumnas/7' && init?.method === 'PUT')
      expect(put).toBeDefined()
      const body = JSON.parse((put![1] as RequestInit).body as string)
      expect(body.endDate).toBeNull()
      expect(body.phone).toBe('1155550000')
    })
  })

  it('muestra el 409 de DNI repetido debajo del campo DNI', async () => {
    const fetchMock = vi.fn().mockImplementation(async (url: string, init?: RequestInit) =>
      url === '/api/admin/alumnas' && init?.method === 'POST'
        ? respuesta(409, { error: 'Ya existe una alumna con ese DNI' })
        : respuesta(200, planes),
    )
    const user = montar({}, fetchMock)
    await user.type(screen.getByLabelText('Nombre'), 'Ana')
    await user.type(screen.getByLabelText('Apellido'), 'Gómez')
    await user.type(screen.getByLabelText('DNI'), '30123456')
    await screen.findByRole('option', { name: 'Mensual' })
    await user.click(screen.getByRole('button', { name: 'Guardar' }))

    const aviso = await screen.findByText('Ya existe una alumna con ese DNI')
    expect(aviso).toHaveAttribute('role', 'alert')
    expect(screen.getByLabelText('DNI').parentElement).toContainElement(aviso)
  })

  it('no ofrece "Registrar pago" para una alumna inactiva', async () => {
    const fetchMock = vi.fn().mockImplementation(async () => respuesta(200, planes))
    montar({ alumna: { ...alumna, isActive: false } }, fetchMock)
    expect(screen.queryByRole('button', { name: 'Registrar pago' })).not.toBeInTheDocument()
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
