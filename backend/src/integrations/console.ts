import type { EmailSender, MercadoPagoGateway, OwnerNotifier } from './types.js';

/** Implementaciones de desarrollo: solo loguean, con el prefijo `[dev]`. */

export function consoleMercadoPago(publicUrl: string): MercadoPagoGateway {
  return {
    async createPreference(i) {
      console.log(`[dev] Mercado Pago: preferencia ${i.paymentId} (${i.title}, $${i.amount})`);
      return { checkoutUrl: `${publicUrl}/pago/exito` };
    },
    async getPayment(id) {
      throw new Error(`[dev] Mercado Pago no está configurado: no se puede consultar el pago ${id}`);
    },
  };
}

/**
 * Aviso al dueño: por ahora solo se registra en el log del servidor.
 * Para sumar otro canal (WhatsApp, email, Telegram) alcanza con otra implementación de `OwnerNotifier`.
 */
export function consoleOwner(): OwnerNotifier {
  return {
    async send(text) {
      console.log(`[aviso] Aviso al dueño: ${text}`);
    },
  };
}

export function consoleEmail(): EmailSender {
  return {
    async send({ to, subject, text }) {
      console.log(`[dev] Email a ${to}: ${subject}\n${text}`);
    },
  };
}
