export type MpStatus =
  | 'approved'
  | 'pending'
  | 'in_process'
  | 'authorized'
  | 'rejected'
  | 'cancelled'
  | 'refunded'
  | 'charged_back';

/**
 * Mercado Pago no conoce ese pago (404). Sin `statusCode`, a propósito: no es un
 * error HTTP de nuestra API. El webhook lo trata como pago desconocido y responde 200.
 */
export class MpPaymentNotFound extends Error {
  constructor(mpPaymentId: string) {
    super(`Mercado Pago no conoce el pago ${mpPaymentId}`);
    this.name = 'MpPaymentNotFound';
  }
}

export interface MercadoPagoGateway {
  createPreference(i: {
    paymentId: string;
    title: string;
    amount: number;
    planId: number;
  }): Promise<{ checkoutUrl: string }>;
  getPayment(mpPaymentId: string): Promise<{
    id: string;
    status: MpStatus;
    externalReference: string | null;
    amount: number;
  }>;
}

export interface OwnerNotifier {
  send(text: string): Promise<void>;
}

export interface EmailSender {
  send(m: { to: string; subject: string; text: string }): Promise<void>;
}

export interface Clock {
  now(): Date;
  /** Fecha de hoy `YYYY-MM-DD` en la zona horaria del gimnasio. */
  today(): string;
}
