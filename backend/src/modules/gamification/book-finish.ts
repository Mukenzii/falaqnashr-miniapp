/**
 * Kitob tugatilganini aniqlash qoidalari
 * (BACKEND_API.md §4.3 "Bob/kitob tugatish validatsiyasi", Q18).
 *
 * Ikki shart **birga** bajarilishi kerak: foiz chegarasiga yetish
 * va kitobga sarflangan haqiqiy vaqtning yetarli ulushi. Yolg'iz
 * foiz yetarli emas — ilova istalgan foizni yuborishi mumkin,
 * vaqt esa anti-cheat filtridan o'tgan.
 */

/**
 * Foiz chegaraga yetdimi.
 *
 * **Shartnomadan ongli chetlanish.** Q18 "chegarani shu sessiyada
 * **kesib o'tish**" deb yozilgan (`startPercent < threshold ≤
 * endPercent`). Qat'iy kesib o'tish bir martalik hodisa, va u
 * vaqtinchalik har qanday sababda mukofotni **butunlay** yo'q
 * qilardi: kunlik chegaraga yetgan, o'lchov hali yo'q (admin
 * `estimatedReadingMinutes` ni to'ldirmagan) yoki vaqt ulushi
 * o'sha daqiqada yetmagan bo'lsa — keyingi sessiyada saqlangan
 * progress allaqachon chegaradan yuqori bo'lgani uchun kesib
 * o'tish hech qachon takrorlanmasdi.
 *
 * Q18 ning maqsadi — v2 dan oldin tugatilgan kitoblar uchun
 * to'lamaslik — baribir ta'minlanadi: `ClaimFinishedBooks`
 * migratsiyasi ularning `BOOK:{userId}:{bookId}` kalitini band
 * qiladi, kalit esa unikal. Ya'ni himoya kalitda, ketma-ketlikda
 * emas.
 */
export function reachedThreshold(currentPercent: number, threshold: number): boolean {
  return currentPercent >= threshold;
}

/**
 * Kitobga sarflangan vaqt yetarlimi.
 *
 * `5% → 100%` kabi keskin sakrash faqat resume uchun saqlanadi va
 * yong'oq bermaydi — aynan shu shart buni ushlaydi.
 *
 * Kutilgan vaqt noma'lum bo'lsa `false`: o'lchovsiz tasdiqlash
 * yong'oqni tekinga tarqatish bo'lardi.
 */
export function hasEnoughTime(
  consumedSeconds: number,
  expectedSeconds: number | null,
  minFinishShare: number,
): boolean {
  if (!expectedSeconds || expectedSeconds <= 0) {
    return false;
  }
  return consumedSeconds >= expectedSeconds * minFinishShare;
}
