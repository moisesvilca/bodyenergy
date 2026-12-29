import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createIntegrations } from '../src/integrations/index.js';
import { createMercadoPago } from '../src/integrations/mercadopago.js';
import { MpPaymentNotFound } from '../src/integrations/types.js';
import { testConfig } from './helpers.js';

const sdk = vi.hoisted(() => ({
  create: vi.fn(),
  get: vi.fn(),
}));

vi.mock('mercadopago', () => ({
  MercadoPagoConfig: class {},
  Preference: class {
    create = sdk.create;
  },
  Payment: class {
    get = sdk.get;
  },
}));

describe('createIntegrations', () => {
  it('sin credenciales usa las implementaciones de consola, sin lanzar', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const config = testConfig();
    const { mp, owner, email } = createIntegrations(config);

    const pref = await mp.createPreference({ paymentId: 'p1', title: 'Mensual', amount: 1000, planId: 1 });
    expect(pref.checkoutUrl).toBe(`${config.publicUrl}/pago/exito`);
    await expect(owner.send('hola')).resolves.toBeUndefined();
    await expect(email.send({ to: 'a@b.c', subject: 's', text: 't' })).resolves.toBeUndefined();
    expect(log.mock.calls.flat().join(' ')).toContain('[dev]');
    log.mockRestore();
    warn.mockRestore();
  });

  it('el aviso al dueño solo se registra en el log, también en producción, y no avisa nada por consola de warn', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const config = testConfig({
      isProduction: true,
      mp: { accessToken: 'mp-secreto', webhookSecret: 'w' },
      smtp: { host: 'h', port: 465, user: 'u@x.com', password: 'clave-smtp' },
    });
    const result = createIntegrations(config);

    await expect(result.owner.send('hola')).resolves.toBeUndefined();
    expect(log.mock.calls.flat().join(' ')).toContain('Aviso al dueño: hola');
    expect(warn).not.toHaveBeenCalled();
    log.mockRestore();
    warn.mockRestore();
  });
});

describe('createMercadoPago', () => {
  beforeEach(() => {
    sdk.create.mockReset();
    sdk.get.mockReset();
  });

  it('crea la preferencia con external_reference y devuelve init_point', async () => {
    sdk.create.mockResolvedValue({ init_point: 'https://mp.test/checkout' });
    const mp = createMercadoPago({ accessToken: 'tok', publicUrl: 'https://gym.test' });
    const res = await mp.createPreference({ paymentId: 'pay-1', title: 'Mensual', amount: 15000, planId: 3 });

    expect(res.checkoutUrl).toBe('https://mp.test/checkout');
    const { body } = sdk.create.mock.calls[0]![0];
    expect(body.external_reference).toBe('pay-1');
    expect(body.items).toEqual([
      { id: '3', title: 'Mensual', quantity: 1, unit_price: 15000, currency_id: 'ARS' },
    ]);
    expect(body.notification_url).toBe('https://gym.test/api/webhooks/mercadopago');
    expect(body.back_urls.success).toBe('https://gym.test/pago/exito');
    expect(body.auto_return).toBe('approved');
  });

  it('no manda auto_return con una URL que no es https', async () => {
    sdk.create.mockResolvedValue({ init_point: 'https://mp.test/checkout' });
    const mp = createMercadoPago({ accessToken: 'tok', publicUrl: 'http://localhost:5173' });
    await mp.createPreference({ paymentId: 'pay-1', title: 'Mensual', amount: 15000, planId: 3 });
    expect(sdk.create.mock.calls[0]![0].body).not.toHaveProperty('auto_return');
  });

  it('mapea el pago consultado', async () => {
    sdk.get.mockResolvedValue({
      id: 99,
      status: 'approved',
      external_reference: 'pay-1',
      transaction_amount: 15000,
    });
    const mp = createMercadoPago({ accessToken: 'tok', publicUrl: 'https://gym.test' });
    expect(await mp.getPayment('99')).toEqual({
      id: '99',
      status: 'approved',
      externalReference: 'pay-1',
      amount: 15000,
    });
  });

  it('un error del SDK sale como Error plano, sin statusCode', async () => {
    sdk.get.mockRejectedValue(Object.assign(new Error('boom'), { statusCode: 500, status: 500 }));
    sdk.create.mockRejectedValue({ message: 'bad request', status: 400, statusCode: 400 });
    const mp = createMercadoPago({ accessToken: 'tok', publicUrl: 'https://gym.test' });

    const e1 = await mp.getPayment('1').catch((e) => e);
    expect(e1).toBeInstanceOf(Error);
    expect(e1).not.toHaveProperty('statusCode');

    const e2 = await mp
      .createPreference({ paymentId: 'p', title: 't', amount: 1, planId: 1 })
      .catch((e) => e);
    expect(e2).toBeInstanceOf(Error);
    expect(e2).not.toHaveProperty('statusCode');
    expect(e1).not.toBeInstanceOf(MpPaymentNotFound);
  });

  it('un 404 de MP al consultar el pago sale como MpPaymentNotFound, sin statusCode', async () => {
    sdk.get.mockRejectedValue({ message: 'Payment not found', status: 404 });
    const mp = createMercadoPago({ accessToken: 'tok', publicUrl: 'https://gym.test' });
    const err = await mp.getPayment('123456').catch((e) => e);
    expect(err).toBeInstanceOf(MpPaymentNotFound);
    expect(err).not.toHaveProperty('statusCode');
  });
});
