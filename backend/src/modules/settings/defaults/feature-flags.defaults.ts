/**
 * Feature flaglar (`gamification-core.md` §3).
 *
 * **Tekis obyekt**: kalitlarda nuqta bor, ichma-ich emas. Ilova
 * yo'q kalitni o'z standarti bilan to'ldiradi — shuning uchun
 * ro'yxat to'liq bo'lishi muhim: bitta kalit tushib qolsa, admin
 * o'sha bo'limni panelda ko'radi, lekin o'chira olmaydi.
 *
 * Qiymatlar manbai — `ADMIN_PANEL.md` §2.1 jadvali va §3 namunasi.
 * `gamification-core.md` §3 dagi ro'yxatda `search.bookRequests` va
 * `payments.promoCodes` `true` turadi — u eskirgan: ikkisi ham
 * ilovada **hali yo'q** ekranlar, flagni yoqish ishlamaydigan
 * maydonni ko'rsatardi.
 *
 * To'rtta flag ataylab `false` — hammasi bir sababdan: server
 * tomoni tayyor bo'lsa ham ilovada ko'rsatadigan narsa yo'q.
 * - `gamification.wrapped` — "Yil yakuni" faqat dekabrda ochiladi
 *   (`wrapped.availableFrom`), flag esa butun yil ko'rinib turardi;
 * - `book.formatSync` — audio↔matn moslik (`sync-map`) hali
 *   hech bir kitobda to'ldirilmagan;
 * - `search.bookRequests` — "Kitob so'rash" v2.0 ilovasida yo'q
 *   (P2); backend `/book-requests` moduli tayyor, ilova emas;
 * - `payments.promoCodes` — promokod maydoni ilovada yashirilgan va
 *   `promoCode` yuborilmaydi (Payme oqimiga tegilmagan). Yoqilsa,
 *   ilova chegirmani hisoblay olmaydigan maydon chiqarardi.
 *
 * `gamification.yearlyChallenge` hujjat seed'i bo'yicha `true`
 * (ADMIN_API.md §6 Q18). BACKEND_API tavsiyasi — launch yilida
 * `false`, chunki oktabr oxirida boshlangan foydalanuvchi birinchi
 * kundanoq "19 ta kitob ortda" holatini ko'radi. Qaror mahsulot
 * egasida; backend qiymatni hard-code qilmaydi, faqat flagni
 * o'qiydi, ya'ni panelda bir bosishda o'zgaradi.
 */
export const FEATURE_FLAGS_DEFAULT: Record<string, boolean> = {
  'gamification.enabled': true,
  'gamification.dailyGoal': true,
  'gamification.streak': true,
  'gamification.levels': true,
  'gamification.badges': true,
  'gamification.stats': true,
  'gamification.yearlyChallenge': true,
  'gamification.rewards': true,
  'gamification.wrapped': false,
  'social.friends': true,
  'social.leaderboardGlobal': true,
  'social.prizes': true,
  'reader.highlightsSync': true,
  'book.formatSync': false,
  'search.bookRequests': false,
  'payments.promoCodes': false,
  'navigation.achievementsTab': true,
};
