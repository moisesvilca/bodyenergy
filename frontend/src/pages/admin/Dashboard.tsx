import type { Alumna, Pago } from '@bodyenergy/shared'
import { useState } from 'react'
import PagoEstadoBadge from '../../components/PagoEstadoBadge'
import RegistrarPagoDialog from '../../components/RegistrarPagoDialog'
import EstadoBadge from '../../components/EstadoBadge'
import { Button, Card } from '../../components/ui'
import { formatARS, formatFecha } from '../../lib/format'
import { useResumen } from '../../lib/queries'

const METODOS: Record<Pago['method'], string> = {
  mercadopago: 'Mercado Pago',
  efectivo: 'Efectivo',
  transferencia: 'Transferencia',
}

function Tarjeta({ titulo, valor }: { titulo: string; valor: string }) {
  return (
    <Card>
      <p className="text-sm text-texto-suave">{titulo}</p>
      <p className="font-display text-4xl leading-none text-texto">{valor}</p>
    </Card>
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
          <p className="text-texto-suave">Nadie vence esta semana 🎉</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {data.proximos.map((a) => (
              <li key={a.id}>
                <Card className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold">
                      {a.firstName} {a.lastName}
                    </p>
                    <p className="text-sm text-texto-suave">{a.endDate ? formatFecha(a.endDate) : '—'}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <EstadoBadge estado={a.estado} />
                    <Button className="min-h-11 px-3 text-sm" onClick={() => setElegida(a)}>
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
          <p className="text-texto-suave">Todavía no hay pagos.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {data.ultimosPagos.map((p) => (
              <li key={p.id}>
                <Card className="flex items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold">{p.alumnaNombre}</p>
                    <p className="text-sm text-texto-suave">
                      {p.planName} · {METODOS[p.method]}
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <p className="font-semibold">{formatARS(p.amount)}</p>
                    <PagoEstadoBadge estado={p.status} />
                  </div>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </section>

      {elegida && <RegistrarPagoDialog key={elegida.id} alumna={elegida} onCerrar={() => setElegida(null)} />}
    </div>
  )
}
