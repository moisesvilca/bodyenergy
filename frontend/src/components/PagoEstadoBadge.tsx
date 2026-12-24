import type { PagoEstado } from '@bodyenergy/shared'
import { PAGO_ESTADOS } from '../lib/pagoEstados'

export default function PagoEstadoBadge({ estado }: { estado: PagoEstado }) {
  const { texto, clase } = PAGO_ESTADOS[estado]
  return <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${clase}`}>{texto}</span>
}
