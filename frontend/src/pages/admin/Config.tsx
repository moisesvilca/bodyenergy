import { Button, Card } from '../../components/ui'
import { ApiError } from '../../lib/api'
import { useProbarTelegram } from '../../lib/queries'
import { useTema, type Tema } from '../../lib/theme'

const OPCIONES_TEMA: { valor: Tema; etiqueta: string }[] = [
  { valor: 'claro', etiqueta: 'Claro' },
  { valor: 'oscuro', etiqueta: 'Oscuro' },
  { valor: 'sistema', etiqueta: 'Según el celular' },
]

export default function Config() {
  const probar = useProbarTelegram()
  const [tema, cambiarTema] = useTema()

  const mensaje = probar.isSuccess
    ? '¡Listo! Revisá Telegram.'
    : probar.isError
      ? probar.error instanceof ApiError && probar.error.status === 502
        ? 'No se pudo enviar. Revisá TELEGRAM_BOT_TOKEN y TELEGRAM_CHAT_ID en el servidor.'
        : 'No pudimos probar el aviso. Intentá de nuevo.'
      : null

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

      <Card className="flex flex-col gap-3">
        <h2 className="font-display text-2xl">Avisos por Telegram</h2>
        <p className="text-sm text-texto-suave">Recibís un mensaje cada vez que una alumna paga.</p>
        <div>
          <Button onClick={() => probar.mutate()} disabled={probar.isPending}>
            {probar.isPending ? 'Enviando…' : 'Probar aviso de Telegram'}
          </Button>
        </div>
        {mensaje && (
          <p role={probar.isError ? 'alert' : 'status'} className={probar.isError ? 'text-sm text-red-600 dark:text-red-400' : 'text-sm text-green-700 dark:text-green-400'}>
            {mensaje}
          </p>
        )}

        <h3 className="mt-2 font-semibold">Cómo vincular el bot</h3>
        <ol className="list-decimal space-y-1 pl-5 text-sm">
          <li>
            Creá el bot con <strong>@BotFather</strong> en Telegram (comando <code>/newbot</code>) y copiá el token.
          </li>
          <li>Abrí el chat con tu bot nuevo y escribile <code>/start</code>.</li>
          <li>
            Obtené tu chat id: abrí <code>https://api.telegram.org/bot&lt;TOKEN&gt;/getUpdates</code> y buscá{' '}
            <code>chat → id</code>.
          </li>
          <li>
            Cargá las variables <code>TELEGRAM_BOT_TOKEN</code> y <code>TELEGRAM_CHAT_ID</code> en el servidor y
            reinicialo.
          </li>
        </ol>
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
