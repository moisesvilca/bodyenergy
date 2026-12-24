interface Props {
  tagline?: string
  /** Barra del panel de administración. */
  compact?: boolean
  /** Foto de fondo (con velo rojo encima) para las páginas públicas. */
  backgroundImage?: string
}

export default function BrandHeader({ tagline = 'Recargá tu energía', compact = false, backgroundImage }: Props) {
  if (compact) {
    return (
      <div className="flex items-baseline gap-3 bg-brand px-4 py-2 text-crema">
        <span className="text-[10px] font-light tracking-[0.5em]">GIMNASIO</span>
        <span className="font-display text-2xl leading-none">BODY ENERGY</span>
      </div>
    )
  }
  return (
    <header
      className="relative bg-brand bg-cover bg-center text-center text-crema"
      style={backgroundImage ? { backgroundImage: `url(${backgroundImage})` } : undefined}
    >
      <div className={`px-6 py-10 ${backgroundImage ? 'bg-brand/85' : ''}`}>
        <p className="text-xs font-light tracking-[0.5em]">GIMNASIO</p>
        <h1 className="font-display text-6xl leading-none sm:text-7xl">BODY ENERGY</h1>
        <p className="mt-2 text-sm">{tagline}</p>
      </div>
    </header>
  )
}
