import { RedisService } from './redis.service';

/**
 * Cache-aside yordamchisi: `key` Redis'da bo'lsa qaytaradi, bo'lmasa `fn()`
 * natijasini olib `ttlSeconds` bilan keshlaydi. Issiq, hammaga bir xil ommaviy
 * ro'yxatlar uchun (bosh sahifa bannerlari, new/recommended) — DB yukini
 * keskin kamaytiradi. Invalidatsiya — TTL orqali (qisqa, sekundlar).
 *
 * `key` `null` bo'lsa kesh **butunlay chetlab o'tiladi** (o'qilmaydi
 * ham, yozilmaydi ham). Bu "keshlanmasin" ni chaqiruvchida `if` bilan
 * ikkiga ajratmasdan aytish uchun: kalit foydalanuvchi beradigan
 * cheksiz qiymatga bog'liq bo'lsa (ixtiyoriy UUID, ixtiyoriy son),
 * uni keshlash Redis'ni bir martalik kalitlar bilan to'ldirardi —
 * `listPopular` dagi filtrlangan yo'lga qarang.
 */
export async function cached<T>(
  redis: RedisService,
  key: string | null,
  ttlSeconds: number,
  fn: () => Promise<T>,
): Promise<T> {
  if (key === null) {
    return fn();
  }
  const hit = await redis.get(key);
  if (hit !== null) {
    return JSON.parse(hit) as T;
  }
  const value = await fn();
  await redis.set(key, JSON.stringify(value), ttlSeconds);
  return value;
}
