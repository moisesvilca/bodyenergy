import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['test/**/*.test.ts'],
    // Cada test clona una base PGlite ya migrada; con varios archivos en paralelo puede superar los 5 s.
    testTimeout: 15_000,
    hookTimeout: 15_000,
  },
});
