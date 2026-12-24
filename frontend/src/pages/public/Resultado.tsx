const messages = {
  exito: { title: '¡Pago recibido!', body: 'Tu membresía se renovará en unos instantes.' },
  pendiente: { title: 'Pago pendiente', body: 'Te avisaremos cuando se acredite.' },
  error: { title: 'No se pudo completar el pago', body: 'Puedes intentarlo de nuevo.' },
} as const

export default function Resultado({ estado }: { estado: keyof typeof messages }) {
  const { title, body } = messages[estado]
  return (
    <main className="mx-auto max-w-md p-6 text-center">
      <h1 className="mb-2 text-2xl font-bold">{title}</h1>
      <p>{body}</p>
      <a className="mt-6 inline-block text-blue-600 underline" href="/pagar">
        Volver
      </a>
    </main>
  )
}
