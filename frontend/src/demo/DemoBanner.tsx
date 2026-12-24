import { resetDemo } from './handlers'

/** Pastilla fija (solo en modo demo) para avisar que los datos son de ejemplo y reiniciarlos. */
export default function DemoBanner() {
  return (
    <div data-demo-banner className="print:hidden fixed bottom-20 left-3 z-[35] flex items-center gap-2 rounded-full bg-[#1A1A1A] px-4 py-2 text-xs text-[#FFE9A0] shadow-lg md:bottom-3">
      <span>Modo demo · datos de ejemplo</span>
      <button
        type="button"
        className="rounded-full bg-[#FF3030] px-3 py-1 font-semibold text-white"
        onClick={() => {
          resetDemo()
          window.location.reload()
        }}
      >
        Reiniciar
      </button>
    </div>
  )
}
