export type MpStatus =
  | 'approved'
  | 'pending'
  | 'in_process'
  | 'authorized'
  | 'rejected'
  | 'cancelled'
  | 'refunded'
  | 'charged_back';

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
