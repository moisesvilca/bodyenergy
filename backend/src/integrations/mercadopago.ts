import { MercadoPagoConfig, Payment, Preference } from 'mercadopago';
import { MpPaymentNotFound, type MercadoPagoGateway, type MpStatus } from './types.js';

/**
 * Error plano: sin `statusCode`, para que el manejador de errores responda 500
 * (y Mercado Pago reintente el webhook) en vez de mapearlo a un 4xx.
 */
function wrap(action: string, err: unknown): Error {
  const detail = err instanceof Error ? err.message : typeof err === 'object' && err && 'message' in err ? String(err.message) : String(err);
  return new Error(`Mercado Pago: falló ${action}: ${detail}`);
}

export function createMercadoPago(cfg: { accessToken: string; publicUrl: string }): MercadoPagoGateway {
  const client = new MercadoPagoConfig({ accessToken: cfg.accessToken });
  const preference = new Preference(client);
  const payment = new Payment(client);

  return {
    async createPreference({ paymentId, title, amount, planId }) {
      try {
        const res = await preference.create({
          body: {
            items: [{ id: String(planId), title, quantity: 1, unit_price: amount, currency_id: 'ARS' }],
            external_reference: paymentId,
            back_urls: {
              success: `${cfg.publicUrl}/pago/exito`,
              pending: `${cfg.publicUrl}/pago/pendiente`,
              failure: `${cfg.publicUrl}/pago/error`,
            },
            notification_url: `${cfg.publicUrl}/api/webhooks/mercadopago`,
            // Mercado Pago rechaza auto_return con URLs que no son https (p. ej. localhost).
            ...(cfg.publicUrl.startsWith('https://') ? { auto_return: 'approved' as const } : {}),
          },
        });
        if (!res.init_point) throw new Error('la respuesta no trae init_point');
        return { checkoutUrl: res.init_point };
      } catch (err) {
        throw wrap('crear la preferencia', err);
      }
    },

    async getPayment(mpPaymentId) {
      try {
        const res = await payment.get({ id: mpPaymentId });
        return {
          id: String(res.id),
          status: res.status as MpStatus,
          externalReference: res.external_reference ?? null,
          amount: res.transaction_amount ?? 0,
        };
      } catch (err) {
        const status =
          typeof err === 'object' && err !== null
            ? ((err as { status?: unknown }).status ?? (err as { statusCode?: unknown }).statusCode)
            : undefined;
        if (status === 404) throw new MpPaymentNotFound(mpPaymentId);
        throw wrap('consultar el pago', err);
      }
    },
  };
}
