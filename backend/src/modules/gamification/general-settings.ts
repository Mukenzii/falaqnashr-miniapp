/**
 * `gamification` kalitining server tomoni (gamification-core.md §3).
 *
 * Kalitning qolgan maydonlari (`timezone`, `dayBoundaryTime`,
 * `currency`) ilovaga `app-config` orqali chiqadi va server
 * mantig'iga ta'sir qilmaydi — ular bu yerda o'qilmaydi.
 *
 * `lateEventStreakWindowHours` esa **faqat server** uchun
 * (`app-config` proyeksiyasi uni oq ro'yxatga kiritmagan):
 * kechikib kelgan oflayn ma'lumot (§4.6) o'tgan kunni
 * "bajarilgan"ga aylantirsa, seriya shu oyna ichida bo'lsagina
 * qayta hisoblanadi.
 */
export interface GeneralRules {
  /**
   * Kechikkan hodisa seriyani o'zgartira oladigan oyna (soat).
   *
   * Kunlarga `floor(soat / 24)` bilan o'giriladi: kun chegarasi
   * 03:00 bo'lgani uchun soat aniqligi baribir kun kalitigacha
   * yaxlitlanadi, pastga yaxlitlash esa hech qachon kutilganidan
   * ko'proq kunni ochmaydi.
   *
   * **Eng kichik amaldagi qiymat — 1 kun** (`lateStreakDaysBack`):
   * `0` berilsa ham kechagi kun ochiq qoladi. Yarim tunni kesib
   * o'tgan oraliq kechagi kunga tushadi va u jonli oqimda ham
   * qonuniy — oynani butunlay yopish o'sha odatiy holatni
   * buzardi. Ya'ni bu sozlama bilan kechikkan tuzatishni
   * **o'chirib bo'lmaydi**, faqat qisqartirish mumkin.
   */
  lateEventStreakWindowHours: number;
}

export const DEFAULT_GENERAL_RULES: Readonly<GeneralRules> = Object.freeze({
  lateEventStreakWindowHours: 72,
});

/** Oyna chegarasi — adminka maydonidagi oralig'i bilan bir xil (ADMIN_PANEL §3.1). */
const MAX_WINDOW_HOURS = 168;

/**
 * Sozlamani o'qiydi (D4 — har maydon alohida tekshiriladi).
 *
 * Yaroqsiz qiymat standart bilan almashadi: buzuq konfiguratsiya
 * seriyani kutilmaganda qayta hisoblatib yubormasligi kerak.
 */
export function parseGeneralRules(raw: unknown): GeneralRules {
  const entry =
    raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const result: GeneralRules = { ...DEFAULT_GENERAL_RULES };

  const hours = entry.lateEventStreakWindowHours;
  if (
    typeof hours === 'number' &&
    Number.isInteger(hours) &&
    hours >= 0 &&
    hours <= MAX_WINDOW_HOURS
  ) {
    result.lateEventStreakWindowHours = hours;
  }
  return result;
}

/**
 * Oynani kun kaliti farqiga o'giradi.
 *
 * Natija hech qachon `1` dan kichik emas: kechagi kun jonli
 * oqimda ham qonuniy (03:00 chegarasini kesib o'tgan oraliq
 * ikkiga bo'linadi), ya'ni admin oynani `0` qilib qo'yganda ham
 * kechagi kun ishlashda davom etishi kerak.
 */
export function lateStreakDaysBack(rules: GeneralRules): number {
  return Math.max(1, Math.floor(rules.lateEventStreakWindowHours / 24));
}
