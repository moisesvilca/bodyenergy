import { todayIn } from '../src/domain/dates.js';
import type { Config } from '../src/config.js';
import {
  MpPaymentNotFound,
  type Clock,
  type EmailSender,
  type MercadoPagoGateway,
  type MpStatus,
  type OwnerNotifier,
} from '../src/integrations/types.js';

export interface FakePaymentData {
  status: MpStatus;
  externalReference: string | null;
  amount: number;
}

export class FakeMp implements MercadoPagoGateway {
  preferences: Array<{ paymentId: string; title: string; amount: number; planId: number }> = [];
  getPaymentCalls: string[] = [];
  /** Ids que Mercado Pago responde como inexistentes (404). */
  unknownIds = new Set<string>();
  private payments = new Map<string, FakePaymentData>();

  setPayment(id: string, data: FakePaymentData): void {
    this.payments.set(id, data);
  }

  async createPreference(i: { paymentId: string; title: string; amount: number; planId: number }) {
    this.preferences.push(i);
    return { checkoutUrl: `https://mp.test/checkout/${i.paymentId}` };
  }

  async getPayment(mpPaymentId: string) {
    this.getPaymentCalls.push(mpPaymentId);
    const data = this.payments.get(mpPaymentId);
    if (this.unknownIds.has(mpPaymentId)) throw new MpPaymentNotFound(mpPaymentId);
    if (!data) throw new Error(`Pago ${mpPaymentId} no encontrado en FakeMp`);
    return { id: mpPaymentId, ...data };
  }
}

export class FakeOwner implements OwnerNotifier {
  messages: string[] = [];
  fail = false;

  async send(text: string): Promise<void> {
    if (this.fail) throw new Error('Canal de aviso caído');
    this.messages.push(text);
  }
}

export class FakeEmail implements EmailSender {
  sent: Array<{ to: string; subject: string; text: string }> = [];
  failFor = new Set<string>();

  async send(m: { to: string; subject: string; text: string }): Promise<void> {
    if (this.failFor.has(m.to)) throw new Error(`Email caído para ${m.to}`);
    this.sent.push(m);
  }
}

export class FakeClock implements Clock {
  private current: Date;

  constructor(
    private readonly config: Pick<Config, 'timezone'>,
    nowIso: string,
  ) {
    this.current = new Date(nowIso);
  }

  set(nowIso: string): void {
    this.current = new Date(nowIso);
  }

  now(): Date {
    return new Date(this.current);
  }

  today(): string {
    return todayIn(this.config.timezone, this.current);
  }
}
