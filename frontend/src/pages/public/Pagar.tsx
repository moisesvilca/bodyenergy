import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { api } from '../../lib/api'
import { formatARS, formatFecha } from '../../lib/format'
import type { IniciarPagoResponse, MembresiaResponse } from '@bodyenergy/shared'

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
    mutationFn: () =>
      api<IniciarPagoResponse>('/pagos/iniciar', {
        method: 'POST',
        body: JSON.stringify({ documento }),
      }),
    onSuccess: (r) => {
      window.location.href = r.checkoutUrl
    },
  })

  const m = lookup.data

  return (
    <main className="mx-auto max-w-md p-6">
      <h1 className="mb-4 text-2xl font-bold">BodyEnergy â€“ Pagar membresÃ­a</h1>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          lookup.mutate(documento)
        }}
      >
        <input
          className="flex-1 rounded border p-2"
          inputMode="numeric"
          placeholder="Tu DNI"
          value={documento}
          onChange={(e) => setDocumento(e.target.value)}
          required
        />
        <button className="rounded bg-black px-4 py-2 text-white" disabled={lookup.isPending}>
          Buscar
        </button>
      </form>

      {lookup.isError && <p className="mt-4 text-red-600">No encontramos ese documento.</p>}

      {m && (
        <section className="mt-6 rounded border p-4">
          <p>Hola, {m.firstName}</p>
          <p>
            Plan {m.planName} - {formatARS(m.price)}
          </p>
          <p>Vence: {m.endDate ? formatFecha(m.endDate) : '-'}</p>
          <button
            className="mt-4 w-full rounded bg-blue-600 py-2 text-white"
            disabled={pay.isPending}
            onClick={() => pay.mutate()}
          >
            Pagar con Mercado Pago
          </button>
          {pay.isError && <p className="mt-2 text-red-600">No se pudo iniciar el pago.</p>}
        </section>
      )}
    </main>
  )
}
