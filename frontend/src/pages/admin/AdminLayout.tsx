import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { setToken } from '../../lib/api'

const links = [
  ['/admin', 'Dashboard'],
  ['/admin/alumnas', 'Alumnas'],
  ['/admin/planes', 'Planes'],
  ['/admin/pagos', 'Pagos'],
  ['/admin/qr', 'QR'],
] as const

export default function AdminLayout() {
  const navigate = useNavigate()
  return (
    <div className="min-h-screen md:flex">
      <nav className="flex gap-3 border-b p-4 md:w-48 md:flex-col md:border-r md:border-b-0">
        {links.map(([to, label]) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/admin'}
            className={({ isActive }) => (isActive ? 'font-bold' : '')}
          >
            {label}
          </NavLink>
        ))}
        <button
          className="text-left text-sm text-gray-500 md:mt-auto"
          onClick={() => {
            setToken(null)
            navigate('/admin/login')
          }}
        >
          Salir
        </button>
      </nav>
      <main className="flex-1 p-6">
        <Outlet />
      </main>
    </div>
  )
}
