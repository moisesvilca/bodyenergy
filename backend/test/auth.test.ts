import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import { adminUsers } from '../src/db/schema.js';
import { ensureAdmin } from '../src/services/auth.js';
import { authHeader, createTestContext } from './helpers.js';

type Ctx = Awaited<ReturnType<typeof createTestContext>>;

describe('login del dueño', () => {
  let ctx: Ctx;

  beforeEach(async () => {
    ctx = await createTestContext();
    await ensureAdmin(ctx.db, { email: 'dueno@test.com', password: 'clave-segura' });
  });
  afterEach(() => ctx.close());

  const login = (password: string, email = 'dueno@test.com') =>
    ctx.app.inject({ method: 'POST', url: '/api/auth/login', payload: { email, password } });

  it('con credenciales correctas devuelve un token', async () => {
    const res = await login('clave-segura');
    expect(res.statusCode).toBe(200);
    expect(typeof res.json().token).toBe('string');
  });

  it('con contraseña incorrecta responde 401', async () => {
    const res = await login('otra');
    expect(res.statusCode).toBe(401);
    expect(res.json()).toEqual({ error: 'Email o contraseña incorrectos' });
  });

  it('con un email inexistente responde 401', async () => {
    const res = await login('clave-segura', 'nadie@test.com');
    expect(res.statusCode).toBe(401);
  });

  it('el sexto intento en un minuto responde 429', async () => {
    for (let i = 0; i < 5; i++) expect((await login('mal')).statusCode).toBe(401);
    const res = await login('mal');
    expect(res.statusCode).toBe(429);
    expect(res.json()).toEqual({ error: 'Demasiados intentos. Esperá un minuto.' });
  });

  it('con TRUST_PROXY=1, un X-Forwarded-For distinto en cada intento no evita el límite', async () => {
    const otro = await createTestContext({ trustProxy: 1 });
    try {
      await ensureAdmin(otro.db, { email: 'dueno@test.com', password: 'clave-segura' });
      const intento = (n: number) =>
        otro.app.inject({
          method: 'POST',
          url: '/api/auth/login',
          // El cliente falsifica el primer valor; el proxy (1 salto) agrega la IP real al final.
          headers: { 'x-forwarded-for': `10.0.0.${n}, 9.9.9.9` },
          payload: { email: 'dueno@test.com', password: 'mal' },
        });
      for (let i = 1; i <= 5; i++) expect((await intento(i)).statusCode).toBe(401);
      expect((await intento(6)).statusCode).toBe(429);
    } finally {
      await otro.close();
    }
  });

  it('requireAdmin: sin token 401, token inválido 401, con token pasa', async () => {
    // App aparte (sin `ready`) para poder registrar una ruta protegida mínima.
    const app = await buildApp(ctx);
    app.get('/protegida', { preHandler: app.requireAdmin }, async () => ({ ok: true }));
    await app.ready();
    try {
      const sin = await app.inject({ method: 'GET', url: '/protegida' });
      expect(sin.statusCode).toBe(401);
      expect(sin.json()).toEqual({ error: 'Sesión vencida' });

      const malo = await app.inject({ method: 'GET', url: '/protegida', headers: { authorization: 'Bearer basura' } });
      expect(malo.statusCode).toBe(401);

      const { token } = (await login('clave-segura')).json();
      const ok = await app.inject({ method: 'GET', url: '/protegida', headers: { authorization: `Bearer ${token}` } });
      expect(ok.statusCode).toBe(200);
    } finally {
      await app.close();
    }
  });

  it('authHeader() devuelve un header válido', async () => {
    const otro = await createTestContext();
    try {
      const header = await authHeader(otro);
      expect(header.authorization).toMatch(/^Bearer [\w-]+\.[\w-]+\.[\w-]+$/);
    } finally {
      await otro.close();
    }
  });

  it('GET /api/admin/planes: 401 sin token y 200 con authHeader()', async () => {
    const sin = await ctx.app.inject({ method: 'GET', url: '/api/admin/planes' });
    expect(sin.statusCode).toBe(401);
    const otro = await createTestContext();
    try {
      const ok = await otro.app.inject({ method: 'GET', url: '/api/admin/planes', headers: await authHeader(otro) });
      expect(ok.statusCode).toBe(200);
      expect(ok.json()).toEqual([]);
    } finally {
      await otro.close();
    }
  });
});

describe('ensureAdmin', () => {
  it('dos veces con el mismo email deja una sola fila y no pisa la contraseña', async () => {
    const ctx = await createTestContext();
    try {
      await ensureAdmin(ctx.db, { email: 'a@test.com', password: 'uno' });
      await ensureAdmin(ctx.db, { email: 'a@test.com', password: 'dos' });
      expect(await ctx.db.select().from(adminUsers)).toHaveLength(1);
      const ok = await ctx.app.inject({
        method: 'POST',
        url: '/api/auth/login',
        payload: { email: 'a@test.com', password: 'uno' },
      });
      expect(ok.statusCode).toBe(200);
    } finally {
      await ctx.close();
    }
  });

  it('sin admin configurado no hace nada', async () => {
    const ctx = await createTestContext();
    try {
      await ensureAdmin(ctx.db, undefined);
      expect(await ctx.db.select().from(adminUsers)).toHaveLength(0);
    } finally {
      await ctx.close();
    }
  });
});
