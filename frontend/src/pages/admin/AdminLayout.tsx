import { useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import BrandHeader from '../../components/BrandHeader'
import { setToken } from '../../lib/api'

const principales = [
  ['/admin', 'Resumen'],
  ['/admin/alumnas', 'Alumnas'],
  ['/admin/pagos', 'Pagos'],
] as const

const secundarios = [
  ['/admin/planes', 'Planes'],
  ['/admin/qr', 'QR'],
  ['/admin/config', 'Configuración'],
] as const

const claseLink = ({ isActive }: { isActive: boolean }) => (isActive ? 'text-brand font-bold' : 'text-texto')

export default function AdminLayout() {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const masActivo = secundarios.some(([to]) => pathname.startsWith(to))
  const [masAbierto, setMasAbierto] = useState(false)

  const salir = () => {
    setToken(null)
    navigate('/admin/login')
  }

  return (
    <div className="min-h-screen bg-crema/30 text-texto dark:bg-fondo">
      <BrandHeader compact />
      <div className="md:flex">
        {/* Escritorio: navegación lateral */}
        <nav aria-label="Principal" className="hidden w-52 flex-col gap-3 border-r border-borde p-4 md:flex">
          {[...principales, ...secundarios].map(([to, label]) => (
            <NavLink key={to} to={to} end={to === '/admin'} className={claseLink}>
              {label}
            </NavLink>
          ))}
          <button className="mt-4 text-left text-texto-suave hover:text-brand" onClick={salir}>
            Salir
          </button>
        </nav>

        <main className={`min-w-0 flex-1 p-4 md:p-6 ${import.meta.env.VITE_DEMO === '1' ? 'pb-32' : 'pb-24'}`}>
          <Outlet />
        </main>
      </div>

      {/* Celular: barra inferior fija */}
      <nav
        aria-label="Móvil"
        className="fixed inset-x-0 bottom-0 z-30 flex border-t border-borde bg-superficie md:hidden"
      >
        {principales.map(([to, label]) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/admin'}
            onClick={() => setMasAbierto(false)}
            className={(s) => `flex-1 py-3 text-center text-sm ${claseLink(s)}`}
          >
            {label}
          </NavLink>
        ))}
        <button
          className={`flex-1 py-3 text-center text-sm ${masActivo ? 'font-bold text-brand' : ''}`}
          aria-expanded={masAbierto}
          onClick={() => setMasAbierto((v) => !v)}
        >
          Más
        </button>
      </nav>

      {masAbierto && (
        <div className="fixed inset-x-0 bottom-12 z-30 flex flex-col border-t border-borde bg-superficie shadow-lg md:hidden">
          {secundarios.map(([to, label]) => (
            <NavLink
              key={to}
              to={to}
              onClick={() => setMasAbierto(false)}
              className={(s) => `px-4 py-3 ${claseLink(s)}`}
            >
              {label}
            </NavLink>
          ))}
          <button className="px-4 py-3 text-left text-texto-suave" onClick={salir}>
            Salir
          </button>
        </div>
      )}
    </div>
  )
}
