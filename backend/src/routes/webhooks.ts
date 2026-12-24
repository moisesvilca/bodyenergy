import type { FastifyInstance } from 'fastify';
import type { Config } from '../config.js';
import type { Db } from '../db/client.js';
import { HttpError } from '../errors.js';
import { verifyMpSignature } from '../integrations/mpSignature.js';
import type { Clock, MercadoPagoGateway, OwnerNotifier } from '../integrations/types.js';
import { processMpPayment } from '../services/payments.js';

interface WebhookBody {
  type?: unknown;
  data?: { id?: unknown };
}

const asString = (v: unknown): string | undefined =>
  typeof v === 'string' && v !== '' ? v : typeof v === 'number' ? String(v) : undefined;

export async function webhookRoutes(
  api: FastifyInstance,
  deps: { db: Db; config: Config; mp: MercadoPagoGateway; owner: OwnerNotifier; clock: Clock },
): Promise<void> {
  api.post('/webhooks/mercadopago', async (req) => {
    const query = (req.query ?? {}) as Record<string, unknown>;
    const body = (req.body ?? {}) as WebhookBody;
    // Fastify deja `data.id` como clave literal de la query.
    const type = asString(query.type) ?? asString(body.type);
    const dataId = asString(query['data.id']) ?? asString(body.data?.id);

    // Otros tópicos (merchant_order, etc.) se confirman sin procesar.
    if (type !== 'payment' || !dataId) return { ok: true };

    const secret = deps.config.mp.webhookSecret;
    const header = (name: string) => {
      const v = req.headers[name];
      return Array.isArray(v) ? v[0] : v;
    };
    const valid =
      secret !== undefined &&
      verifyMpSignature({
        xSignature: header('x-signature'),
        xRequestId: header('x-request-id'),
        dataId,
        secret,
      });
    if (!valid) {
      // Nunca se loguea el secreto ni la firma: solo qué pago y qué pedido fueron.
      req.log.warn({ dataId, requestId: header('x-request-id') }, 'Firma de Mercado Pago inválida');
      throw new HttpError(401, 'Firma inválida');
    }

    // Si falla, el 500 hace que Mercado Pago reintente el webhook.
    await processMpPayment({ ...deps, log: req.log }, dataId);
    return { ok: true };
  });
}
