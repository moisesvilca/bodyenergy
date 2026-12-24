import type { Estado } from '@bodyenergy/shared'

const ESTILOS: Record<Estado, { texto: string; clases: string }> = {
  al_dia: { texto: 'Al día', clases: 'bg-green-100 text-green-800' },
  por_vencer: { texto: 'Por vencer', clases: 'bg-amber-100 text-amber-800' },
  vencida: { texto: 'Vencida', clases: 'bg-red-100 text-red-800' },
  sin_membresia: { texto: 'Sin membresía', clases: 'bg-stone-200 text-stone-700' },
}

/** Con `inactiva` se muestra la insignia gris "Inactiva" en lugar del estado de la cuota. */
export default function EstadoBadge({ estado, inactiva = false }: { estado: Estado; inactiva?: boolean }) {
  const { texto, clases } = inactiva ? { texto: 'Inactiva', clases: 'bg-stone-300 text-stone-600' } : ESTILOS[estado]
  return (
    <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${clases}`}>
      {texto}
    </span>
  )
}
