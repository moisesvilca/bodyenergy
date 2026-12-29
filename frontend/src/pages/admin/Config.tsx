import { Card } from '../../components/ui'
import { useTema, type Tema } from '../../lib/theme'

const OPCIONES_TEMA: { valor: Tema; etiqueta: string }[] = [
  { valor: 'claro', etiqueta: 'Claro' },
  { valor: 'oscuro', etiqueta: 'Oscuro' },
  { valor: 'sistema', etiqueta: 'Según el celular' },
]

export default function Config() {
  const [tema, cambiarTema] = useTema()

  return (
    <div className="flex max-w-2xl flex-col gap-4">
      <h1 className="font-display text-3xl">Configuración</h1>

      <Card className="flex flex-col gap-3">
        <h2 className="font-display text-2xl">Apariencia</h2>
        <fieldset aria-label="Tema" className="grid gap-2 sm:grid-cols-3">
          <legend className="sr-only">Tema</legend>
          {OPCIONES_TEMA.map((o) => (
            <label
              key={o.valor}
              className={`flex min-h-11 cursor-pointer items-center justify-center gap-1 rounded-lg border-2 px-3 text-sm font-semibold focus-within:ring-2 focus-within:ring-brand ${
                tema === o.valor ? 'border-brand bg-brand/10' : 'border-borde'
              }`}
            >
              <input
                type="radio"
                name="tema"
                value={o.valor}
                checked={tema === o.valor}
                onChange={() => cambiarTema(o.valor)}
                className="sr-only"
              />
              {tema === o.valor && <span aria-hidden="true">✓</span>}
              {o.etiqueta}
            </label>
          ))}
        </fieldset>
      </Card>

      <Card>
        <h2 className="mb-1 font-display text-2xl">Instalar en el celular</h2>
        <p className="text-sm">
          Para instalar el panel en el celular: abrí esta página en Chrome → menú ⋮ → "Agregar a pantalla principal"
        </p>
      </Card>
    </div>
  )
}
