import { createHmac, timingSafeEqual } from 'crypto';

/** The verified user inside Telegram Mini App `initData`. */
export interface TelegramInitDataUser {
  /** Telegram user id as a string: it can be up to 52 bits, so a JS number is not trusted. */
  id: string;
  fullName: string | null;
  username: string | null;
  authDate: Date;
}

/**
 * Verifies the signature of Telegram Mini App `initData` (a query string).
 *
 * Algorithm (core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app):
 *   secret = HMAC_SHA256(key = "WebAppData", data = botToken)
 *   hash   = hex(HMAC_SHA256(key = secret, data = data_check_string))
 * `data_check_string` is every field except `hash`, sorted by key and joined
 * as `key=value` with `\n`.
 *
 * Returns `null` when the signature or the age (`auth_date`) does not match;
 * the reason is not revealed to the client.
 *
 * @param maxAgeSeconds How much time may have passed since `auth_date`, so
 *   that stolen `initData` does not work forever.
 */
export function verifyTelegramInitData(
  initData: string,
  botToken: string,
  maxAgeSeconds: number,
  now: Date = new Date(),
): TelegramInitDataUser | null {
  const params = new URLSearchParams(initData);
  const hash = params.get('hash');
  if (!hash || !/^[0-9a-f]{64}$/i.test(hash)) {
    return null;
  }

  const dataCheckString = [...params.entries()]
    .filter(([key]) => key !== 'hash')
    .map(([key, value]) => `${key}=${value}`)
    .sort()
    .join('\n');

  const secret = createHmac('sha256', 'WebAppData').update(botToken).digest();
  const expected = createHmac('sha256', secret).update(dataCheckString).digest();
  if (!timingSafeEqual(expected, Buffer.from(hash, 'hex'))) {
    return null;
  }

  const authDateSec = Number(params.get('auth_date'));
  if (!Number.isInteger(authDateSec) || authDateSec <= 0) {
    return null;
  }
  const ageSec = now.getTime() / 1000 - authDateSec;
  // A date in the future is rejected too (60s tolerance for clock skew).
  if (ageSec > maxAgeSeconds || ageSec < -60) {
    return null;
  }

  let user: { id?: unknown; first_name?: unknown; last_name?: unknown; username?: unknown };
  try {
    user = JSON.parse(params.get('user') ?? '');
  } catch {
    return null;
  }
  // `id` is a JSON number: Number.isSafeInteger guarantees precision up to 2^53.
  if (!user || typeof user.id !== 'number' || !Number.isSafeInteger(user.id) || user.id <= 0) {
    return null;
  }

  const fullName = [user.first_name, user.last_name]
    .filter((part): part is string => typeof part === 'string' && part.trim().length > 0)
    .join(' ')
    .trim();

  return {
    id: String(user.id),
    fullName: fullName ? fullName.slice(0, 120) : null,
    username: typeof user.username === 'string' ? user.username : null,
    authDate: new Date(authDateSec * 1000),
  };
}
