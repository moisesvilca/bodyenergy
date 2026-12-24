import type { Alumna, Estado } from '@bodyenergy/shared'
import { useEffect, useState } from 'react'
import EstadoBadge from '../../components/EstadoBadge'
import { Button, Card, Input } from '../../components/ui'
import { formatFecha } from '../../lib/format'
import { useAlumnas } from '../../lib/queries'
import AlumnaFormModal from './AlumnaFormModal'

const FILTROS: { valor: Estado | undefined; texto: string }[] = [
  { valor: undefined, texto: 'Todas' },
  { valor: 'al_dia', texto: 'Al día' },
  { valor: 'por_vencer', texto: 'Por vencer' },
  { valor: 'vencida', texto: 'Vencidas' },
  { valor: 'sin_membresia', texto: 'Sin membresía' },
]

const vence = (a: Alumna) => (a.endDate ? `Vence ${formatFecha(a.endDate)}` : 'Sin vencimiento')

export default function Alumnas() {
  const [busqueda, setBusqueda] = useState('')
  const [q, setQ] = useState('')
  const [estado, setEstado] = useState<Estado | undefined>(undefined)
  // `null`: cerrado; `'nueva'`: alta; Alumna: edición.
  const [form, setForm] = useState<Alumna | 'nueva' | null>(null)

  useEffect(() => {
    const t = setTimeout(() => setQ(busqueda.trim()), 300)
    return () => clearTimeout(t)
  }, [busqueda])

  const [inactivas, setInactivas] = useState(false)

  const { data, isPending, isError } = useAlumnas({
    estado,
    q: q || undefined,
    ...(inactivas ? { incluirInactivas: true } : {}),
  })

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="font-display text-3xl">Alumnas</h1>
        <Button onClick={() => setForm('nueva')}>+ Nueva alumna</Button>
      </div>

      <Input
        label="Buscar"
        type="search"
        placeholder="Nombre, apellido o DNI"
        value={busqueda}
        onChange={(e) => setBusqueda(e.target.value)}
      />

      <div role="group" aria-label="Filtrar por estado" className="flex flex-wrap gap-2">
        {FILTROS.map((f) => (
          <button
            key={f.texto}
            type="button"
            aria-pressed={estado === f.valor}
            onClick={() => setEstado(f.valor)}
            className={`rounded-full border px-3 py-1 text-sm font-medium transition-colors ${
              estado === f.valor
                ? 'border-brand bg-brand text-white'
                : 'border-stone-300 bg-white text-tinta hover:bg-stone-100'
            }`}
          >
            {f.texto}
          </button>
        ))}
        <button
          type="button"
          aria-pressed={inactivas}
          onClick={() => setInactivas((x) => !x)}
          className={`rounded-full border border-dashed px-3 py-1 text-sm font-medium transition-colors ${
            inactivas ? 'border-tinta bg-tinta text-white' : 'border-stone-400 bg-white text-tinta hover:bg-stone-100'
          }`}
        >
          Mostrar inactivas
        </button>
      </div>

      {isPending ? (
        <p>Cargando…</p>
      ) : isError ? (
        <p role="alert">No pudimos cargar las alumnas.</p>
      ) : data.length === 0 ? (
        <p className="text-stone-600">No hay alumnas para mostrar.</p>
      ) : (
        <>
          <ul className="flex flex-col gap-2 md:hidden">
            {data.map((a) => (
              <li key={a.id}>
                <button type="button" onClick={() => setForm(a)} className="w-full text-left">
                  <Card className="flex items-center justify-between gap-2">
                    <div>
                      <p className="font-semibold">
                        {a.firstName} {a.lastName}
                      </p>
                      <p className="text-sm text-stone-600">
                        DNI {a.dni} · {a.planName}
                      </p>
                      <p className="text-sm text-stone-600">{vence(a)}</p>
                    </div>
                    <EstadoBadge estado={a.estado} inactiva={!a.isActive} />
                  </Card>
                </button>
              </li>
            ))}
          </ul>

          <table className="hidden w-full text-left md:table">
            <thead className="text-sm text-stone-600">
              <tr>
                <th className="py-2">Alumna</th>
                <th>DNI</th>
                <th>Plan</th>
                <th>Vencimiento</th>
                <th>Estado</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {data.map((a) => (
                <tr key={a.id} className="border-t border-stone-200">
                  <td className="py-2 font-semibold">
                    {a.firstName} {a.lastName}
                  </td>
                  <td>{a.dni}</td>
                  <td>{a.planName}</td>
                  <td>{vence(a)}</td>
                  <td>
                    <EstadoBadge estado={a.estado} inactiva={!a.isActive} />
                  </td>
                  <td className="text-right">
                    <Button
                      variant="ghost"
                      className="px-3 py-1 text-sm"
                      aria-label={`Editar ${a.firstName} ${a.lastName}`}
                      onClick={() => setForm(a)}
                    >
                      Editar
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      {form && (
        <AlumnaFormModal
          key={form === 'nueva' ? 'nueva' : form.id}
          alumna={form === 'nueva' ? undefined : form}
          onCerrar={() => setForm(null)}
        />
      )}
    </div>
  )
}
