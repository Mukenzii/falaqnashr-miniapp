/**
 * Manba kodi qoidalari (`commerce-notifications-support.md` §11).
 *
 * Alohida fayl: bir xil normalizatsiya uchta joyda kerak — adminka
 * kampaniya yaratganda, ro'yxatdan o'tishda kelgan qiymatni
 * tozalashda va hisobotda guruhlashda.
 */

/** Havolada ishlatiladigan shakl: `instagram-dekabr`. */
export const SOURCE_CODE_REGEX = /^[a-z0-9][a-z0-9-]{1,31}$/;

export const SOURCE_CODE_MAX = 32;

/**
 * Kampaniya kodi bo'la olmaydigan qiymatlar.
 *
 * `none` — adminkadagi "manbasi yo'qlar" filtri (`GET
 * /admin/users?source=none`). Shu kodli kampaniya bo'lsa uning
 * foydalanuvchilarini filtrlab bo'lmasdi.
 */
export const RESERVED_SOURCE_CODES: ReadonlySet<string> = new Set(['none']);

export function isReservedSourceCode(code: string): boolean {
  return RESERVED_SOURCE_CODES.has(code);
}

/**
 * Kelgan qiymatni kodga keltiradi yoki `null` qaytaradi.
 *
 * Qiymat **ishonchsiz**: ilova uni deep link query'sidan oladi, ya'ni
 * havolani kim yozgani noma'lum. Shu sababli faqat tanilgan belgilar
 * qoldiriladi va uzunlik kesiladi — aks holda bazaga istalgan matn
 * tushib, hisobotni axlatga aylantirardi.
 *
 * `null` qaytsa — manba shunchaki yozilmaydi; bu xato emas, chunki
 * ro'yxatdan o'tishni manba tufayli to'xtatib bo'lmaydi.
 */
export function normalizeSourceCode(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;

  const cleaned = raw
    .trim()
    .toLowerCase()
    // Bo'sh joy va pastki chiziq — chiziqchaga: `utm_source` qiymatlari
    // ko'pincha `instagram_dec` yoki `instagram dec` ko'rinishida keladi.
    .replace(/[\s_]+/g, '-')
    .replace(/[^a-z0-9-]/g, '')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, SOURCE_CODE_MAX)
    // Kesishdan keyin oxirida chiziqcha qolishi mumkin.
    .replace(/-+$/, '');

  return SOURCE_CODE_REGEX.test(cleaned) && !isReservedSourceCode(cleaned) ? cleaned : null;
}
