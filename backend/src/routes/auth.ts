import { loginRequestSchema, type LoginResponse } from '@bodyenergy/shared';
import type { FastifyInstance } from 'fastify';
import type { Db } from '../db/client.js';
import { HttpError } from '../errors.js';
import { verifyCredentials } from '../services/auth.js';

export async function authRoutes(api: FastifyInstance, deps: { db: Db }): Promise<void> {
  api.post(
    '/auth/login',
    { config: { rateLimit: { max: 5, timeWindow: '1 minute' } } },
    async (req): Promise<LoginResponse> => {
      const { email, password } = loginRequestSchema.parse(req.body);
      const adminId = await verifyCredentials(deps.db, email, password);
      if (adminId === null) throw new HttpError(401, 'Email o contraseña incorrectos');
      const token = api.jwt.sign({ sub: String(adminId) }, { expiresIn: '7d' });
      return { token };
    },
  );
}
