import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Valida el header `x-signature` de los webhooks de Mercado Pago:
 * `ts=<ts>,v1=<hex>`, firmado con HMAC-SHA256 sobre
 * `id:<data.id en minúsculas>;request-id:<x-request-id>;ts:<ts>;`.
 */
export function verifyMpSignature(i: {
  xSignature?: string;
  xRequestId?: string;
  dataId: string;
  secret: string;
}): boolean {
  if (!i.xSignature || !i.xRequestId) return false;

  let ts: string | undefined;
  let v1: string | undefined;
  for (const part of i.xSignature.split(',')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const value = part.slice(idx + 1).trim();
    if (key === 'ts') ts = value;
    else if (key === 'v1') v1 = value;
  }
  // Buffer.from(…, 'hex') trunca en el primer carácter inválido: se exige hex puro de 64.
  if (!ts || !v1 || !/^[0-9a-f]{64}$/i.test(v1)) return false;

  const manifest = `id:${i.dataId.toLowerCase()};request-id:${i.xRequestId};ts:${ts};`;
  const expected = createHmac('sha256', i.secret).update(manifest).digest();
  const received = Buffer.from(v1, 'hex');
  // timingSafeEqual lanza si los largos difieren (o si v1 no era hex válido).
  if (received.length !== expected.length) return false;
  return timingSafeEqual(received, expected);
}
