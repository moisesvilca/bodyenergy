import type { Estado } from '@bodyenergy/shared'

const ESTILOS: Record<Estado, { texto: string; clases: string }> = {
  al_dia: { texto: 'Al día', clases: 'bg-green-100 text-green-800' },
  por_vencer: { texto: 'Por vencer', clases: 'bg-amber-100 text-amber-800' },
  vencida: { texto: 'Vencida', clases: 'bg-red-100 text-red-800' },
  sin_membresia: { texto: 'Sin membresía', clases: 'bg-stone-200 text-stone-700' },
}

export default function EstadoBadge({ estado }: { estado: Estado }) {
  const { texto, clases } = ESTILOS[estado]
  return (
    <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${clases}`}>
      {texto}
    </span>
  )
}
