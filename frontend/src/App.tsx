import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import AdminGuard from './components/AdminGuard'
import AdminLayout from './pages/admin/AdminLayout'
import Alumnas from './pages/admin/Alumnas'
import Config from './pages/admin/Config'
import Dashboard from './pages/admin/Dashboard'
import Login from './pages/admin/Login'
import Pagos from './pages/admin/Pagos'
import Planes from './pages/admin/Planes'
import QR from './pages/admin/QR'
import Pagar from './pages/public/Pagar'
import Resultado from './pages/public/Resultado'

// Carga diferida y condicionada: en el build normal la demo se elimina por completo.
const DemoBanner = import.meta.env.VITE_DEMO === '1' ? lazy(() => import('./demo/DemoBanner')) : null

export default function App() {
  return (
    <>
      {DemoBanner && (
        <Suspense fallback={null}>
          <DemoBanner />
        </Suspense>
      )}
      <Rutas />
    </>
  )
}

function Rutas() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/pagar" replace />} />
      <Route path="/pagar" element={<Pagar />} />
      <Route path="/pago/exito" element={<Resultado estado="exito" />} />
      <Route path="/pago/pendiente" element={<Resultado estado="pendiente" />} />
      <Route path="/pago/error" element={<Resultado estado="error" />} />

      <Route path="/admin/login" element={<Login />} />
      <Route element={<AdminGuard />}>
        <Route path="/admin" element={<AdminLayout />}>
          <Route index element={<Dashboard />} />
          <Route path="alumnas" element={<Alumnas />} />
          <Route path="planes" element={<Planes />} />
          <Route path="pagos" element={<Pagos />} />
          <Route path="qr" element={<QR />} />
          <Route path="config" element={<Config />} />
        </Route>
      </Route>
    </Routes>
  )
}
