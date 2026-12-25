import { cyrillicToLatin, hasCyrillic } from '@modules/search/transliterate';

/**
 * Guruh kaliti — bitta kitob haqidagi turli yozilishlarni
 * birlashtiradi (`moderation.md` §5).
 *
 * Qoidalar hujjatdan: kichik harf, kirill → lotin, apostrof
 * variantlari tenglashtiriladi, tinish belgilari va ortiqcha
 * bo'shliqlar olib tashlanadi.
 *
 * **Chetlanish:** hujjat apostrofni "bitta belgiga" keltirishni
 * aytadi, biz esa uni **butunlay olib tashlaymiz**. Sabab:
 * kirillcha yozilishda apostrof umuman yo'q (`шуълаcи` dagi
 * `ъ` transliteratsiyada tushib qoladi), ya'ni bitta belgiga
 * keltirish `shu'lasi` va `shulasi` ni baribir ikki guruhga
 * ajratardi — kalit aynan shuning oldini olish uchun bor.
 *
 * Nega alohida fayl: kalit **bazada unique** va u o'zgarsa
 * mavjud guruhlar ikkiga bo'linib ketadi. Shuning uchun u
 * qidiruv normallashtirishidan (sozlamaga bog'liq, admin
 * o'zgartira oladi) ataylab ajratilgan.
 */

/** Barcha apostrof ko'rinishlari bitta belgiga keltiriladi. */
const APOSTROPHES = /['ʻʼ‘’`´]/g;

/** Harf va raqamdan boshqasi — ajratuvchi. */
const NON_WORD = /[^\p{L}\p{N}]+/gu;

/**
 * Kalit ustuni kengligi.
 *
 * Transliteratsiya matnni **uzaytiradi** (`ғ` → `g'`), ya'ni
 * 200 belgilik kirillcha so'rov undan uzun kalit berishi
 * mumkin. Kesmasak, `INSERT` ustunga sig'may `500` berardi —
 * foydalanuvchi esa shunchaki uzun nom yozgan.
 */
const MAX_KEY = 200;

export function bookRequestKey(query: string): string {
  const lower = query.trim().toLowerCase();
  const latin = hasCyrillic(lower) ? cyrillicToLatin(lower) : lower;
  const key = latin.replace(APOSTROPHES, '').replace(NON_WORD, ' ').trim().replace(/\s+/g, ' ');
  return key.length <= MAX_KEY ? key : key.slice(0, MAX_KEY).trim();
}
