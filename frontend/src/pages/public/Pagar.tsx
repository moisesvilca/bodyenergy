import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import type { IniciarPagoResponse, MembresiaResponse } from '@bodyenergy/shared'
import BrandHeader from '../../components/BrandHeader'
import EstadoBadge from '../../components/EstadoBadge'
import { Button, Card, Input } from '../../components/ui'
import { ApiError, api } from '../../lib/api'
import { formatARS, formatFecha } from '../../lib/format'
import { redirectTo } from '../../lib/navigation'

function mensajeDeError(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 404) return 'No encontramos ese DNI. Consultá en el gimnasio.'
    if (error.status === 400) return 'Revisá el DNI: tienen que ser 7 u 8 números.'
    if (error.status === 429) return 'Demasiados intentos. Esperá un minuto y probá de nuevo.'
  }
  return 'No pudimos conectarnos. Probá de nuevo.'
}

export default function Pagar() {
  const [documento, setDocumento] = useState('')

  const lookup = useMutation({
    mutationFn: (doc: string) =>
      api<MembresiaResponse>('/public/membresia', {
        method: 'POST',
        body: JSON.stringify({ documento: doc }),
      }),
  })

  const pay = useMutation({
    mutationFn: (doc: string) =>
      api<IniciarPagoResponse>('/pagos/iniciar', {
        method: 'POST',
        body: JSON.stringify({ documento: doc }),
      }),
    onSuccess: (r) => redirectTo(r.checkoutUrl),
  })

  const m = lookup.data

  function cambiarDocumento(valor: string) {
    setDocumento(valor)
    // Si cambia el DNI, la tarjeta anterior ya no corresponde.
    lookup.reset()
    pay.reset()
  }

  return (
    <div className="min-h-screen bg-crema/40 dark:bg-fondo">
      <BrandHeader backgroundImage="/brand/equipo.jpg" />
      <main className="mx-auto flex max-w-md flex-col gap-5 px-5 py-8">
        <h2 className="font-display text-4xl leading-none">Pagá tu membresía</h2>

        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault()
            lookup.mutate(documento)
          }}
        >
          <Input
            label="Tu DNI"
            name="documento"
            inputMode="numeric"
            autoComplete="off"
            className="py-3 text-lg"
            value={documento}
            onChange={(e) => cambiarDocumento(e.target.value)}
            error={lookup.isError ? mensajeDeError(lookup.error) : null}
            required
          />
          <Button type="submit" className="w-full py-3 text-lg" disabled={lookup.isPending}>
            {lookup.isPending ? 'Buscando…' : 'Buscar'}
          </Button>
        </form>

        {m && (
          <Card className="flex flex-col gap-3 p-5">
            <p className="font-display text-3xl leading-none">¡Hola, {m.firstName}!</p>
            <div className="flex items-center justify-between gap-2">
              <p className="text-texto-suave">Plan {m.planName}</p>
              <EstadoBadge estado={m.estado} />
            </div>
            <p className="font-display text-5xl leading-none text-brand">{formatARS(m.price)}</p>
            <p className="text-texto-suave">
              {m.endDate ? `Vence el ${formatFecha(m.endDate)}` : 'Todavía no tenés una membresía activa'}
            </p>
            <Button className="mt-2 w-full py-4 text-lg" disabled={pay.isPending || pay.isSuccess} onClick={() => pay.mutate(documento)}>
              {pay.isPending ? 'Conectando…' : 'Pagar con Mercado Pago'}
            </Button>
            {pay.isError && (
              <p role="alert" className="text-sm text-red-600 dark:text-red-400">
                {mensajeDeError(pay.error)}
              </p>
            )}
          </Card>
        )}
      </main>
    </div>
  )
}
