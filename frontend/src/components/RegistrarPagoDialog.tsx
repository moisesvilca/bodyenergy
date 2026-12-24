import type { Alumna } from '@bodyenergy/shared'
import { useState } from 'react'
import { ApiError } from '../lib/api'
import { formatFecha } from '../lib/format'
import { usePagoManual } from '../lib/queries'
import { Button, Card, Select } from './ui'

interface Props {
  alumna: Alumna
  onCerrar: () => void
  /** Se llama con el nuevo vencimiento cuando el pago se registró. */
  onPagado?: (endDate: string) => void
}

export default function RegistrarPagoDialog({ alumna, onCerrar, onPagado }: Props) {
  const [method, setMethod] = useState<'efectivo' | 'transferencia'>('efectivo')
  const pago = usePagoManual()
  const hecho = pago.isSuccess
  const ocupado = pago.isPending || hecho

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Registrar pago"
      className="fixed inset-0 z-[60] flex justify-center overflow-y-auto bg-black/50 p-4"
    >
      <Card className="mt-auto w-full max-w-sm md:my-auto">
        <h2 className="mb-1 font-display text-2xl">Registrar pago</h2>
        <p className="mb-3 text-sm text-texto-suave">
          {alumna.firstName} {alumna.lastName} · {alumna.planName}
        </p>
        {hecho ? (
          <p role="status" className="mb-3 font-semibold text-green-700 dark:text-green-400">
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
          <p role="alert" className="mt-2 text-sm text-red-600 dark:text-red-400">
            {pago.error instanceof ApiError ? pago.error.message : 'No se pudo registrar el pago.'}
          </p>
        )}
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="ghost" onClick={onCerrar} disabled={pago.isPending}>
            {hecho ? 'Cerrar' : 'Cancelar'}
          </Button>
          {!hecho && (
            <Button disabled={ocupado} onClick={() => 
                pago.mutate(
                  { studentId: alumna.id, method },
                  { onSuccess: (r) => onPagado?.(r.endDate) },
                )
              }
            >
              {pago.isPending ? 'Registrando…' : 'Confirmar'}
            </Button>
          )}
        </div>
      </Card>
    </div>
  )
}
