import { Link } from 'react-router-dom'
import BrandHeader from '../../components/BrandHeader'

const mensajes = {
  exito: { titulo: '¡Listo! Ya recargaste tu energía 💪', cuerpo: 'Tu membresía se actualiza en unos instantes.' },
  pendiente: { titulo: 'Pago pendiente', cuerpo: 'Te avisamos cuando Mercado Pago lo acredite.' },
  error: { titulo: 'No se pudo completar el pago', cuerpo: 'Podés intentarlo de nuevo.' },
} as const

export default function Resultado({ estado }: { estado: keyof typeof mensajes }) {
  const { titulo, cuerpo } = mensajes[estado]
  return (
    <div className="min-h-screen bg-crema/40 dark:bg-fondo">
      <BrandHeader backgroundImage="/brand/equipo.jpg" />
      <main className="mx-auto flex max-w-md flex-col items-center gap-4 px-5 py-10 text-center">
        <h2 className="font-display text-5xl leading-none">{titulo}</h2>
        <p className="text-lg text-texto-suave">{cuerpo}</p>
        <Link
          to="/pagar"
          className="mt-4 block w-full rounded-lg bg-brand px-4 py-4 text-lg font-semibold text-white transition-colors hover:bg-brand-dark"
        >
          Volver
        </Link>
      </main>
    </div>
  )
}
