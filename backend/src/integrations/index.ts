import type { Config } from '../config.js';
import { consoleEmail, consoleMercadoPago, consoleOwner } from './console.js';
import { createEmail } from './email.js';
import { createMercadoPago } from './mercadopago.js';
import type { EmailSender, MercadoPagoGateway, OwnerNotifier } from './types.js';

/** Usa la integración real si hay credenciales; si no, la de consola. */
export function createIntegrations(config: Config): {
  mp: MercadoPagoGateway;
  owner: OwnerNotifier;
  email: EmailSender;
} {
  const { accessToken } = config.mp;
  const { user, password } = config.smtp;

  const mp = accessToken
    ? createMercadoPago({ accessToken, publicUrl: config.publicUrl })
    : consoleMercadoPago(config.publicUrl);
  // Por ahora el aviso al dueño solo se registra en el log (decisión del 2026-12-29).
  const owner: OwnerNotifier = consoleOwner();

  let email: EmailSender;
  if (user && password) {
    email = createEmail({ ...config.smtp, user, password });
  } else {
    if (config.isProduction) {
      console.warn('[config] SMTP_USER/SMTP_PASSWORD sin configurar: los emails solo se van a loguear.');
    }
    email = consoleEmail();
  }
  return { mp, owner, email };
}
