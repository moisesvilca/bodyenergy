import type { Alumna } from '@bodyenergy/shared'
import { useState, type FormEvent } from 'react'
import RegistrarPagoDialog from '../../components/RegistrarPagoDialog'
import { Button, Card, Input, Select } from '../../components/ui'
import { ApiError } from '../../lib/api'
import { useGuardarAlumna, usePlanes } from '../../lib/queries'
import { fromAlumna, toAlumnaInput, type AlumnaFormValues } from './alumnaForm'

const VACIO: AlumnaFormValues = {
  firstName: '',
  lastName: '',
  dni: '',
  email: '',
  phone: '',
  planId: '',
  endDate: '',
  isActive: true,
}

interface Props {
  /** Si viene, se edita; si no, se da de alta. */
  alumna?: Alumna
  onCerrar: () => void
}

export default function AlumnaFormModal({ alumna, onCerrar }: Props) {
  const planes = usePlanes()
  const guardar = useGuardarAlumna()
  const [v, setV] = useState<AlumnaFormValues>(alumna ? fromAlumna(alumna) : VACIO)
  const [errorDni, setErrorDni] = useState<string | null>(null)
  const [errorForm, setErrorForm] = useState<string | null>(null)
  const [pagando, setPagando] = useState(false)

  const set = <K extends keyof AlumnaFormValues>(k: K, valor: AlumnaFormValues[K]) =>
    setV((prev) => ({ ...prev, [k]: valor }))

  // Planes activos; al editar se conserva el plan actual aunque esté inactivo.
  const opciones = (planes.data ?? []).filter((p) => p.isActive || String(p.id) === v.planId)
  const planId = v.planId || (opciones[0] ? String(opciones[0].id) : '')

  const cambiarActiva = (activa: boolean) => {
    if (!activa && !window.confirm(`¿Dar de baja a ${v.firstName}? No se borra el historial`)) return
    set('isActive', activa)
  }

  const enviar = (e: FormEvent) => {
    e.preventDefault()
    setErrorDni(null)
    setErrorForm(null)
    const input = toAlumnaInput({ ...v, planId })
    // En edición, un vencimiento sin cambios no se manda (null lo deja como está):
    // así no se pisa un pago de Mercado Pago que entró con el formulario abierto.
    if (alumna && v.endDate === fromAlumna(alumna).endDate) input.endDate = null
    guardar.mutate(
      { ...input, id: alumna?.id },
      {
        onSuccess: onCerrar,
        onError: (err) => {
          if (err instanceof ApiError && err.status === 409) setErrorDni(err.message)
          else setErrorForm(err instanceof ApiError ? err.message : 'No se pudo guardar la alumna.')
        },
      },
    )
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={alumna ? 'Editar alumna' : 'Nueva alumna'}
      className="fixed inset-0 z-40 flex justify-center overflow-y-auto bg-black/50 p-4"
    >
      <Card className="mt-auto w-full max-w-lg md:my-auto">
        <h2 className="mb-3 font-display text-2xl">{alumna ? 'Editar alumna' : 'Nueva alumna'}</h2>
        <form onSubmit={enviar} className="flex flex-col gap-3">
          <div className="grid gap-3 md:grid-cols-2">
            <Input label="Nombre" required value={v.firstName} onChange={(e) => set('firstName', e.target.value)} />
            <Input label="Apellido" required value={v.lastName} onChange={(e) => set('lastName', e.target.value)} />
          </div>
          <Input
            label="DNI"
            required
            inputMode="numeric"
            value={v.dni}
            error={errorDni}
            onChange={(e) => {
              set('dni', e.target.value)
              setErrorDni(null)
            }}
          />
          <Input
            label="Email"
            type="email"
            hint="Para recordarle cuando vence"
            value={v.email}
            onChange={(e) => set('email', e.target.value)}
          />
          <Input label="Teléfono" type="tel" value={v.phone} onChange={(e) => set('phone', e.target.value)} />
          <Select label="Plan" required value={planId} onChange={(e) => set('planId', e.target.value)}>
            {opciones.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
                {p.isActive ? '' : ' (inactivo)'}
              </option>
            ))}
          </Select>
          <Input
            label="Vence el"
            type="date"
            hint="Completalo si ya tiene la cuota paga"
            value={v.endDate}
            onChange={(e) => set('endDate', e.target.value)}
          />

          {alumna && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="flex items-center gap-2 text-sm font-medium">
                <input
                  type="checkbox"
                  role="switch"
                  className="h-5 w-5 accent-brand"
                  checked={v.isActive}
                  onChange={(e) => cambiarActiva(e.target.checked)}
                />
                Activa
              </label>
              {alumna.isActive && (
                <Button type="button" variant="ghost" onClick={() => setPagando(true)}>
                  Registrar pago
                </Button>
              )}
            </div>
          )}

          {errorForm && (
            <p role="alert" className="text-sm text-red-600 dark:text-red-400">
              {errorForm}
            </p>
          )}

          <div className="mt-2 flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={onCerrar} disabled={guardar.isPending}>
              Cancelar
            </Button>
            <Button type="submit" disabled={guardar.isPending || !planId}>
              {guardar.isPending ? 'Guardando…' : 'Guardar'}
            </Button>
          </div>
        </form>
      </Card>
      {pagando && alumna && (
        <RegistrarPagoDialog
          alumna={alumna}
          onCerrar={() => setPagando(false)}
          onPagado={(endDate) => set('endDate', endDate)}
        />
      )}
    </div>
  )
}
