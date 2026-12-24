import type { LoginRequest, LoginResponse } from '@bodyenergy/shared'
import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import BrandHeader from '../../components/BrandHeader'
import { Button, Card, Input } from '../../components/ui'
import { api, ApiError, setToken } from '../../lib/api'

export default function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const navigate = useNavigate()

  const login = useMutation({
    mutationFn: () =>
      api<LoginResponse>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password } satisfies LoginRequest),
      }),
    onSuccess: ({ token }) => {
      setToken(token)
      navigate('/admin')
    },
  })

  return (
    <div className="min-h-screen bg-crema/30 dark:bg-fondo">
      <BrandHeader />
      <main className="mx-auto max-w-sm p-4">
        <Card>
          <h2 className="mb-4 font-display text-3xl">Panel del gimnasio</h2>
          <form
            className="flex flex-col gap-3"
            onSubmit={(e) => {
              e.preventDefault()
              login.mutate()
            }}
          >
            <Input
              label="Email"
              type="email"
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
            <Input
              label="Contraseña"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
            <Button disabled={login.isPending || login.isSuccess}>Entrar</Button>
            {login.isError && (
              <p role="alert" className="text-sm text-red-600 dark:text-red-400">
                {login.error instanceof ApiError ? login.error.message : 'No se pudo iniciar sesión.'}
              </p>
            )}
          </form>
        </Card>
      </main>
    </div>
  )
}
