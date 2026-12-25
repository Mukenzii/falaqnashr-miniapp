/** Bloklangan/o'chirilgan foydalanuvchilarning access tokenini darhol
 * kuchsizlantirish uchun Redis denylist kalit prefiksi. */
export const DENYLIST_PREFIX = 'auth:denylist:';

export function denylistKey(userId: string): string {
  return `${DENYLIST_PREFIX}${userId}`;
}

/** `'15m' | '900' | '1h'` ko'rinishini sekundga aylantiradi (default 900). */
export function parseExpiryToSeconds(value: string | undefined, fallback = 900): number {
  if (!value) return fallback;
  const match = /^(\d+)\s*([smhd])?$/.exec(value.trim());
  if (!match) return fallback;
  const n = parseInt(match[1], 10);
  const unit = match[2];
  const mult = unit === 'm' ? 60 : unit === 'h' ? 3600 : unit === 'd' ? 86400 : 1;
  return n * mult;
}

/**
 * Rotatsiyadan keyin eski refresh token shuncha soniya davomida yana qabul
 * qilinadi (yangi juftlik beriladi). Tarmoqda javob yo'qolgan klient tizimdan
 * chiqib ketmasligi uchun. O'g'irlangan token uchun oyna juda tor.
 */
export const REFRESH_GRACE_SECONDS = 60;
