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

export function consoleOwner(): OwnerNotifier {
  return {
    async send(text) {
      console.log(`[dev] Telegram al dueño: ${text}`);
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
