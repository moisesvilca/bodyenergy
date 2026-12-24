import type { OwnerNotifier } from './types.js';

export function createTelegram(
  cfg: { botToken: string; chatId: string },
  fetchFn: typeof fetch = fetch,
): OwnerNotifier {
  return {
    async send(text) {
      const res = await fetchFn(`https://api.telegram.org/bot${cfg.botToken}/sendMessage`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ chat_id: cfg.chatId, text }),
        signal: AbortSignal.timeout(10_000),
      });
      // Nunca se incluye la URL en el error: lleva el token del bot.
      if (!res.ok) throw new Error(`Telegram respondió ${res.status}`);
    },
  };
}
