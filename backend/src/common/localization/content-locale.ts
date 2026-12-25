/**
 * Katalog kontenti (kitob nomi, tavsifi va h.k.) qaysi tillarda saqlanishi.
 * uz-lotin va uz-kirill — bir tilning ikki yozuvi; ru/en kelajakda qo'shiladi.
 * JSONB saqlash tufayli yangi locale qo'shish DB migratsiyasini talab qilmaydi.
 */
export const CONTENT_LOCALES = ['uz', 'uz-Cyrl', 'ru', 'en'] as const;

export type ContentLocale = (typeof CONTENT_LOCALES)[number];

/** Asosiy (majburiy) til — boshqalari bo'lmasa shu ishlatiladi. */
export const DEFAULT_CONTENT_LOCALE: ContentLocale = 'uz';

/**
 * **Lotin yozuvidagi** locale'lar — ularda kirill harfi bo'lmasligi
 * kerak (`IsLatinScript`, mobil javobi 2026-11-07 §3).
 *
 * Alohida ro'yxat, chunki "majburiy" va "lotin yozuvida" — **ikki
 * boshqa narsa**. `LocalizedTextMax` tekshiruvni `required`
 * (ya'ni `DEFAULT_CONTENT_LOCALE`) bo'yicha qo'ysa, bu faqat
 * `DEFAULT_CONTENT_LOCALE === 'uz'` ekani uchun ishlaydi: kimdir
 * uni `'uz-Cyrl'` ga o'zgartirsa, tekshiruv **kirill** maydoniga
 * ko'chib, to'g'ri kiritilgan har bir yozuv 400 olardi.
 *
 * `en` ham ro'yxatda: inglizcha maydondagi kirill matn ham
 * o'qilmaydi. `ru` va `uz-Cyrl` esa, tabiiyki, yo'q.
 */
export const LATIN_CONTENT_LOCALES: ReadonlySet<ContentLocale> = new Set<ContentLocale>([
  'uz',
  'en',
]);

/**
 * Tarjimalanadigan matn maydoni: locale → matn.
 * Entity'da `@Column({ type: 'jsonb' }) title: LocalizedText;` ko'rinishida.
 */
export type LocalizedText = Partial<Record<ContentLocale, string>>;
