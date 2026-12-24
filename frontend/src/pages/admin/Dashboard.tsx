import type { Alumna, Pago } from '@bodyenergy/shared'
import { useState } from 'react'
import EstadoBadge from '../../components/EstadoBadge'
import { Button, Card, Select } from '../../components/ui'
import { ApiError } from '../../lib/api'
import { formatARS, formatFecha } from '../../lib/format'
import { usePagoManual, useResumen } from '../../lib/queries'

const METODOS: Record<Pago['method'], string> = {
  mercadopago: 'Mercado Pago',
  efectivo: 'Efectivo',
  transferencia: 'Transferencia',
}

function Tarjeta({ titulo, valor }: { titulo: string; valor: string }) {
  return (
    <Card>
      <p className="text-sm text-stone-600">{titulo}</p>
      <p className="font-display text-4xl leading-none text-tinta">{valor}</p>
    </Card>
  )
}

function RegistrarPago({ alumna, onCerrar }: { alumna: Alumna; onCerrar: () => void }) {
  const [method, setMethod] = useState<'efectivo' | 'transferencia'>('efectivo')
  const pago = usePagoManual()
  const hecho = pago.isSuccess
  const ocupado = pago.isPending || hecho

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Registrar pago"
      className="fixed inset-0 z-40 flex items-end justify-center bg-black/50 p-4 md:items-center"
    >
      <Card className="w-full max-w-sm">
        <h2 className="mb-1 font-display text-2xl">Registrar pago</h2>
        <p className="mb-3 text-sm text-stone-600">
          {alumna.firstName} {alumna.lastName} · {alumna.planName}
        </p>
        {hecho ? (
          <p role="status" className="mb-3 font-semibold text-green-700">
            Listo, vence el {formatFecha(pago.data.endDate)}
          </p>
        ) : (
          <Select
            label="Método"
            value={method}
            disabled={ocupado}
            onChange={(e) => setMethod(e.target.value as 'efectivo' | 'transferencia')}
          >
            <option value="efectivo">Efectivo</option>
            <option value="transferencia">Transferencia</option>
          </Select>
        )}
        {pago.isError && (
          <p role="alert" className="mt-2 text-sm text-red-600">
            {pago.error instanceof ApiError ? pago.error.message : 'No se pudo registrar el pago.'}
          </p>
        )}
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="ghost" onClick={onCerrar} disabled={pago.isPending}>
            {hecho ? 'Cerrar' : 'Cancelar'}
          </Button>
          {!hecho && (
            <Button disabled={ocupado} onClick={() => pago.mutate({ studentId: alumna.id, method })}>
              {pago.isPending ? 'Registrando…' : 'Confirmar'}
            </Button>
          )}
        </div>
      </Card>
    </div>
  )
}

export default function Dashboard() {
  const { data, isPending, isError } = useResumen()
  const [elegida, setElegida] = useState<Alumna | null>(null)

  if (isPending) return <p>Cargando…</p>
  if (isError) return <p role="alert">No pudimos cargar el resumen.</p>

  return (
    <div className="flex flex-col gap-6">
      <h1 className="font-display text-3xl">Resumen</h1>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Tarjeta titulo="Al día" valor={String(data.alDia)} />
        <Tarjeta titulo="Por vencer" valor={String(data.porVencer)} />
        <Tarjeta titulo="Vencidas" valor={String(data.vencidas)} />
        <Tarjeta titulo="Cobrado este mes" valor={formatARS(data.cobradoMes)} />
      </div>

      <section>
        <h2 className="mb-2 font-display text-2xl">Vencen esta semana</h2>
        {data.proximos.length === 0 ? (
          <p className="text-stone-600">Nadie vence esta semana 🎉</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {data.proximos.map((a) => (
              <li key={a.id}>
                <Card className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold">
                      {a.firstName} {a.lastName}
                    </p>
                    <p className="text-sm text-stone-600">{a.endDate ? formatFecha(a.endDate) : '—'}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <EstadoBadge estado={a.estado} />
                    <Button className="px-3 py-1.5 text-sm" onClick={() => setElegida(a)}>
                      Registrar pago
                    </Button>
                  </div>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2 className="mb-2 font-display text-2xl">Últimos pagos</h2>
        {data.ultimosPagos.length === 0 ? (
          <p className="text-stone-600">Todavía no hay pagos.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {data.ultimosPagos.map((p) => (
              <li key={p.id}>
                <Card className="flex items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold">{p.alumnaNombre}</p>
                    <p className="text-sm text-stone-600">
                      {p.planName} · {METODOS[p.method]}
                    </p>
                  </div>
                  <p className="font-semibold">{formatARS(p.amount)}</p>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </section>

      {elegida && <RegistrarPago key={elegida.id} alumna={elegida} onCerrar={() => setElegida(null)} />}
    </div>
  )
}
