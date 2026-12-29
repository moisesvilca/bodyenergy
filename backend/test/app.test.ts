import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { loadConfig } from '../src/config.js';
import { createTestContext } from './helpers.js';

const closers: Array<() => Promise<void>> = [];
afterEach(async () => {
  while (closers.length) await closers.pop()!();
});

async function ctx(overrides?: Parameters<typeof createTestContext>[0]) {
  const c = await createTestContext(overrides);
  closers.push(c.close);
  return c;
}

describe('esqueleto de la app', () => {
  it('GET /api/health da 200 { ok: true }', async () => {
    const { app } = await ctx();
    const res = await app.inject({ method: 'GET', url: '/api/health' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ ok: true });
  });

  it('un /api/* desconocido da 404', async () => {
    const { app } = await ctx();
    const res = await app.inject({ method: 'GET', url: '/api/nada' });
    expect(res.statusCode).toBe(404);
    expect(res.json()).toEqual({ error: 'No encontrado' });
  });

  it('sirve index.html como fallback de SPA', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'be-static-'));
    writeFileSync(join(dir, 'index.html'), '<p>spa</p>');
    const { app } = await ctx({ staticDir: dir });
    const res = await app.inject({ method: 'GET', url: '/admin/alumnas' });
    expect(res.statusCode).toBe(200);
    expect(res.body).toContain('spa');
  });

  it('con estáticos, archivos inexistentes y /api dan 404 JSON, no index.html', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'be-static-'));
    writeFileSync(join(dir, 'index.html'), '<p>spa</p>');
    const { app } = await ctx({ staticDir: dir });
    for (const url of ['/assets/x.js', '/favicon.ico', '/assets/x.js?v=1', '/api', '/api?x=1', '/api/nada']) {
      const res = await app.inject({ method: 'GET', url });
      expect(res.statusCode, url).toBe(404);
      expect(res.json(), url).toEqual({ error: 'No encontrado' });
    }
    const spa = await app.inject({ method: 'GET', url: '/admin/alumnas?x=1' });
    expect(spa.statusCode).toBe(200);
    expect(spa.body).toContain('spa');
  });

  it('GET /api da 404 JSON', async () => {
    const { app } = await ctx();
    const res = await app.inject({ method: 'GET', url: '/api' });
    expect(res.statusCode).toBe(404);
    expect(res.json()).toEqual({ error: 'No encontrado' });
  });

  it('acepta POST sin cuerpo y sin Content-Type', async () => {
    const { app } = await ctx();
    const res = await app.inject({ method: 'POST', url: '/api/nada' });
    expect(res.statusCode).toBe(404);
  });

  it('acepta POST con Content-Type JSON y cuerpo vacío (no da 400)', async () => {
    const { app } = await ctx();
    const res = await app.inject({
      method: 'POST',
      url: '/api/nada',
      headers: { 'content-type': 'application/json' },
      payload: '',
    });
    expect(res.statusCode).toBe(404);
  });

  it('un JSON mal formado da 400 con { error }', async () => {
    const { app } = await ctx();
    const res = await app.inject({
      method: 'POST',
      url: '/api/nada',
      headers: { 'content-type': 'application/json' },
      payload: '{roto',
    });
    expect(res.statusCode).toBe(400);
    expect(res.json()).toEqual({ error: 'Datos inválidos' });
  });
});

describe('loadConfig', () => {
  it('en producción nombra las variables faltantes', () => {
    expect(() => loadConfig({ NODE_ENV: 'production' })).toThrow(/MP_ACCESS_TOKEN/);
  });

  it('usa los defaults de desarrollo', () => {
    const c = loadConfig({});
    expect(c.isProduction).toBe(false);
    expect(c.port).toBe(3000);
    expect(c.publicUrl).toBe('http://localhost:5173');
    expect(c.jwtSecret).toBe('dev-secret');
    expect(c.timezone).toBe('America/Argentina/Cordoba');
    expect(c.reminderHour).toBe(9);
    expect(c.pgliteDir).toBe('.data/pglite');
    expect(c.smtp).toMatchObject({ host: 'smtp.gmail.com', port: 465 });
    expect(c.admin).toBeUndefined();
  });

  it('normaliza PUBLIC_URL sin barras al final', () => {
    expect(loadConfig({ PUBLIC_URL: 'https://gym.test//' }).publicUrl).toBe('https://gym.test');
  });

  it('TRUST_PROXY: 1 por defecto, numérico, y 0 lo deshabilita', () => {
    expect(loadConfig({}).trustProxy).toBe(1);
    expect(loadConfig({ TRUST_PROXY: '0' }).trustProxy).toBe(0);
    expect(loadConfig({ TRUST_PROXY: '2' }).trustProxy).toBe(2);
    expect(() => loadConfig({ TRUST_PROXY: 'x' })).toThrow(/TRUST_PROXY/);
  });

  it('el logger está en info por defecto', () => {
    expect(loadConfig({}).logLevel).toBe('info');
  });

  it('en producción exige un JWT_SECRET de al menos 32 caracteres', () => {
    const base = {
      NODE_ENV: 'production',
      PUBLIC_URL: 'https://gym.test',
      DATABASE_URL: 'postgres://x',
      MP_ACCESS_TOKEN: 'a',
      MP_WEBHOOK_SECRET: 'b',
      TELEGRAM_BOT_TOKEN: 'c',
      TELEGRAM_CHAT_ID: 'd',
    };
    expect(() => loadConfig({ ...base, JWT_SECRET: 'corto' })).toThrow(
      'JWT_SECRET debe tener al menos 32 caracteres',
    );
    expect(loadConfig({ ...base, JWT_SECRET: 'x'.repeat(32) }).jwtSecret).toHaveLength(32);
  });

  it('en producción Telegram es opcional: sin token ni chat no lanza', () => {
    const c = loadConfig({
      NODE_ENV: 'production',
      PUBLIC_URL: 'https://gym.test',
      DATABASE_URL: 'postgres://x',
      MP_ACCESS_TOKEN: 'a',
      MP_WEBHOOK_SECRET: 'b',
      JWT_SECRET: 'x'.repeat(32),
    });
    expect(c.telegram).toEqual({ botToken: undefined, chatId: undefined });
  });

  it('lee admin solo si están email y password', () => {
    const c = loadConfig({ ADMIN_EMAIL: 'a@b.c', ADMIN_PASSWORD: 'x' });
    expect(c.admin).toEqual({ email: 'a@b.c', password: 'x' });
  });
});
