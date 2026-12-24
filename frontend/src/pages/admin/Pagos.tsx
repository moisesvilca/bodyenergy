import type { PagoEstado, PagoMetodo } from '@bodyenergy/shared'
import { useState } from 'react'
import { Input, Select } from '../../components/ui'
import { formatARS, formatFechaISO, mesActual } from '../../lib/format'
import { usePagos } from '../../lib/queries'

const METODOS: Record<PagoMetodo, string> = {
  mercadopago: 'Mercado Pago',
  efectivo: 'Efectivo',
  transferencia: 'Transferencia',
}

const ESTADOS: Record<PagoEstado, { texto: string; clase: string }> = {
  aprobado: { texto: 'Aprobado', clase: 'bg-green-100 text-green-800' },
  pendiente: { texto: 'Pendiente', clase: 'bg-amber-100 text-amber-800' },
  rechazado: { texto: 'Rechazado', clase: 'bg-stone-200 text-stone-700' },
  cancelado: { texto: 'Cancelado', clase: 'bg-stone-200 text-stone-700' },
  devuelto: { texto: 'Devuelto', clase: 'bg-stone-200 text-stone-700' },
}

const MESES = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
]

/** `2027-01` → `enero 2027`. */
const nombreMes = (mes: string) => {
  const [anio, m] = mes.split('-')
  return `${MESES[Number(m) - 1] ?? mes} ${anio}`
}

function Estado({ estado }: { estado: PagoEstado }) {
  const { texto, clase } = ESTADOS[estado]
  return <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${clase}`}>{texto}</span>
}

export default function Pagos() {
  const [mes, setMes] = useState(mesActual)
  const [estado, setEstado] = useState<PagoEstado | ''>('')
  const { data, isPending, isError } = usePagos(mes || mesActual(), estado || undefined)

  return (
    <div className="flex flex-col gap-4">
      <h1 className="font-display text-3xl">Pagos</h1>

      <div className="grid gap-3 sm:grid-cols-2 md:max-w-xl">
        <Input label="Mes" type="month" value={mes} onChange={(e) => setMes(e.target.value)} />
        <Select label="Estado" value={estado} onChange={(e) => setEstado(e.target.value as PagoEstado | '')}>
          <option value="">Todos</option>
          {(Object.keys(ESTADOS) as PagoEstado[]).map((e) => (
            <option key={e} value={e}>
              {ESTADOS[e].texto}
            </option>
          ))}
        </Select>
      </div>

      {isPending ? (
        <p>Cargando…</p>
      ) : isError ? (
        <p role="alert">No pudimos cargar los pagos.</p>
      ) : (
        <>
          <p className="text-lg font-semibold">
            Cobrado en {nombreMes(mes || mesActual())}: {formatARS(data.totalAprobado)}
          </p>

          {data.pagos.length === 0 ? (
            <p className="text-stone-600">No hay pagos en este período.</p>
          ) : (
            <>
              <ul className="flex flex-col gap-2 md:hidden">
                {data.pagos.map((p) => (
                  <li key={p.id} className="rounded-xl border border-stone-200 bg-white p-3 shadow-sm">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-semibold">{p.alumnaNombre}</p>
                      <Estado estado={p.status} />
                    </div>
                    <p className="text-sm text-stone-600">
                      {formatFechaISO(p.approvedAt ?? p.createdAt)} · {p.planName}
                    </p>
                    <p className="text-sm">
                      {formatARS(p.amount)} · {METODOS[p.method]}
                    </p>
                  </li>
                ))}
              </ul>

              <table className="hidden w-full text-left md:table">
                <thead className="text-sm text-stone-600">
                  <tr>
                    <th className="py-2">Fecha</th>
                    <th>Alumna</th>
                    <th>Plan</th>
                    <th>Monto</th>
                    <th>Método</th>
                    <th>Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {data.pagos.map((p) => (
                    <tr key={p.id} className="border-t border-stone-200">
                      <td className="py-2">{formatFechaISO(p.approvedAt ?? p.createdAt)}</td>
                      <td className="font-semibold">{p.alumnaNombre}</td>
                      <td>{p.planName}</td>
                      <td>{formatARS(p.amount)}</td>
                      <td>{METODOS[p.method]}</td>
                      <td>
                        <Estado estado={p.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
        </>
      )}
    </div>
  )
}
