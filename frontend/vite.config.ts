import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // La API (Fastify) corre en el puerto 3000 durante el desarrollo.
    proxy: { '/api': process.env.VITE_API_URL ?? 'http://localhost:3000' },
  },
})
