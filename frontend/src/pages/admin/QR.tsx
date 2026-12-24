import { QRCodeSVG } from 'qrcode.react'
import { Button } from '../../components/ui'

export default function QR() {
  const url = `${window.location.origin}/pagar`
  return (
    <section className="flex flex-col items-center gap-4">
      {/* Oculta navegación y demo, y centra el cartel en la hoja A4. */}
      <style>{`
        @page { size: A4; margin: 15mm; }
        @media print {
          nav, header, .no-imprimir, [data-demo-banner] { display: none !important; }
          body, .bg-fondo, .bg-crema\\/30 { background: #fff !important; }
          main { padding: 0 !important; }
          .cartel {
            box-shadow: none !important;
            border: 0 !important;
            min-height: 260mm;
            justify-content: center;
          }
        }
      `}</style>

      <h1 className="no-imprimir self-start font-display text-3xl print:hidden">QR de pago</h1>

      <div className="cartel flex w-full max-w-xl flex-col items-center gap-6 rounded-xl border border-borde bg-superficie p-8 text-center shadow-sm">
        <img src="/brand/logo.png" alt="Body Energy" className="h-24 w-auto" />
        <p className="font-display text-5xl leading-none text-brand sm:text-6xl">ESCANEÁ Y PAGÁ TU CUOTA</p>
        <QRCodeSVG value={url} size={320} level="M" marginSize={2} className="h-auto max-w-full" />
        <p className="break-all text-lg font-medium">{url}</p>
        <p className="text-xl">Recargá tu energía 💪</p>
      </div>

      <Button className="no-imprimir print:hidden" onClick={() => window.print()}>
        Imprimir
      </Button>
    </section>
  )
}
