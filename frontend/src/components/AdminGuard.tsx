import { Navigate, Outlet } from 'react-router-dom'
import { getToken } from '../lib/api'

export default function AdminGuard() {
  return getToken() ? <Outlet /> : <Navigate to="/admin/login" replace />
}
