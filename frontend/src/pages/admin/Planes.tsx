import type { Plan } from '@bodyenergy/shared'
import { useState, type FormEvent } from 'react'
import { Button, Card, Input } from '../../components/ui'
import { ApiError } from '../../lib/api'
import { formatARS } from '../../lib/format'
import { useGuardarPlan, usePlanes } from '../../lib/queries'

function PlanForm({ plan, onCerrar }: { plan?: Plan; onCerrar: () => void }) {
  const guardar = useGuardarPlan()
  const [name, setName] = useState(plan?.name ?? '')
  const [price, setPrice] = useState(plan ? String(plan.price) : '')
  const [durationDays, setDuration] = useState(plan ? String(plan.durationDays) : '30')
  const [isActive, setActive] = useState(plan?.isActive ?? true)
  const [error, setError] = useState<string | null>(null)

  const enviar = (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    guardar.mutate(
      { id: plan?.id, name: name.trim(), price: Number(price), durationDays: Number(durationDays), isActive },
      {
        onSuccess: onCerrar,
        onError: (err) => setError(err instanceof ApiError ? err.message : 'No se pudo guardar el plan.'),
      },
    )
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={plan ? 'Editar plan' : 'Nuevo plan'}
      className="fixed inset-0 z-40 flex justify-center overflow-y-auto bg-black/50 p-4"
    >
      <Card className="mt-auto w-full max-w-md md:my-auto">
        <h2 className="mb-3 font-display text-2xl">{plan ? 'Editar plan' : 'Nuevo plan'}</h2>
        <form onSubmit={enviar} className="flex flex-col gap-3">
          <Input label="Nombre" required value={name} onChange={(e) => setName(e.target.value)} />
          <Input
            label="Precio"
            type="number"
            required
            min={1}
            step={1}
            inputMode="numeric"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
          />
          <Input
            label="Duración en días"
            type="number"
            required
            min={1}
            step={1}
            inputMode="numeric"
            value={durationDays}
            onChange={(e) => setDuration(e.target.value)}
          />
          <label className="flex items-center gap-2 text-sm font-medium">
            <input
              type="checkbox"
              className="h-5 w-5 accent-brand"
              checked={isActive}
              onChange={(e) => setActive(e.target.checked)}
            />
            Activo
          </label>
          {error && (
            <p role="alert" className="text-sm text-red-600 dark:text-red-400">
              {error}
            </p>
          )}
          <div className="mt-2 flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={onCerrar} disabled={guardar.isPending}>
              Cancelar
            </Button>
            <Button type="submit" disabled={guardar.isPending}>
              {guardar.isPending ? 'Guardando…' : 'Guardar'}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  )
}

export default function Planes() {
  const { data, isPending, isError } = usePlanes()
  // `null`: cerrado; `'nuevo'`: alta; Plan: edición.
  const [form, setForm] = useState<Plan | 'nuevo' | null>(null)

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="font-display text-3xl">Planes</h1>
        <Button onClick={() => setForm('nuevo')}>+ Nuevo plan</Button>
      </div>

      {isPending ? (
        <p>Cargando…</p>
      ) : isError ? (
        <p role="alert">No pudimos cargar los planes.</p>
      ) : data.length === 0 ? (
        <p className="text-texto-suave">Todavía no hay planes. Creá el primero.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {data.map((p) => (
            <li key={p.id}>
              <Card className="flex items-center justify-between gap-3">
                <div>
                  <p className="font-semibold">
                    {p.name}
                    {!p.isActive && (
                      <span className="ml-2 rounded-full bg-stone-200 px-2 py-0.5 text-xs font-medium text-texto-suave dark:bg-stone-800 dark:text-stone-300">
                        Inactivo
                      </span>
                    )}
                  </p>
                  <p className="text-sm text-texto-suave">
                    {formatARS(p.price)} · {p.durationDays} días
                  </p>
                </div>
                <Button
                  variant="ghost"
                  className="min-h-11 px-3 text-sm"
                  aria-label={`Editar ${p.name}`}
                  onClick={() => setForm(p)}
                >
                  Editar
                </Button>
              </Card>
            </li>
          ))}
        </ul>
      )}

      {form && (
        <PlanForm
          key={form === 'nuevo' ? 'nuevo' : form.id}
          plan={form === 'nuevo' ? undefined : form}
          onCerrar={() => setForm(null)}
        />
      )}
    </div>
  )
}
