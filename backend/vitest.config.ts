import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['test/**/*.test.ts'],
    // Cada test levanta un PGlite y corre las migraciones: con varios archivos en paralelo supera los 5 s.
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
