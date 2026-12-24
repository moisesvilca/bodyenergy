import { QRCodeSVG } from 'qrcode.react'

export default function QR() {
  const url = `${window.location.origin}/pagar`
  return (
    <section>
      <h1 className="mb-4 text-2xl font-bold">QR de pago</h1>
      <QRCodeSVG value={url} size={256} marginSize={2} />
      <p className="mt-2 text-sm text-gray-600">{url}</p>
      <button
        className="mt-4 rounded bg-black px-4 py-2 text-white print:hidden"
        onClick={() => window.print()}
      >
        Imprimir
      </button>
    </section>
  )
}
