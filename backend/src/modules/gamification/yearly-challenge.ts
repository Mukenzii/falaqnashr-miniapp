import { LocalizedText } from '@common/localization';

/** `yearlyChallenge` sozlamasi (ADMIN_PANEL.md §2.12). */
export interface YearlyChallengeRules {
  year: number;
  /** `{year}` va `{target}` o'rinbosarlari bilan. */
  title: LocalizedText | null;
  defaultTargetBooks: number;
  userCanChangeTarget: boolean;
  targetOptions: number[];
  /** `false` — faqat e-kitoblar sanaladi. */
  countsAudio: boolean;
  completionBadgeCode: string | null;
  /**
   * Yil bo'yicha maqsad: `{ "2026": 4 }`.
   *
   * 2026 — **mini-marafon** (mahsulot egasi qarori, 2026-11-05):
   * launch oktabr oxirida bo'ldi, ikki oyda 24 kitob real emas.
   * Ro'yxatda yo'q yil `defaultTargetBooks` ni oladi, ya'ni
   * 2027-yil 1-yanvarda o'zi 24 ga qaytadi — hech kim hech
   * narsani o'zgartirmasa ham.
   */
  targetsByYear: Readonly<Record<string, number>>;
  /**
   * v2 launch kuni (`YYYY-MM-DD`, Toshkent) yoki `null`.
   *
   * Ikki joyda ishlatiladi:
   *
   * 1. **"Ortda/oldinda" hisobi** shu kundan boshlanadi (yoki
   *    foydalanuvchi ro'yxatdan o'tgan kundan — qaysi biri
   *    keyin bo'lsa). 1-yanvardan hisoblansa, oktabrda chiqqan
   *    ilovada hamma "19 ta kitob ortda" ni ko'rardi.
   * 2. **Eski o'qishlar chegarasi**: shu kungacha tugatilgan
   *    kitoblar `reading_progress` dan sanaladi (A2 qarori).
   *    Keyingilari esa faqat tekshirilgan ledger yozuvidan —
   *    aks holda marafonni `PUT /books/:id/progress` bilan
   *    bir necha so'rovda yakunlash mumkin bo'lardi.
   *
   * `null` — hali belgilanmagan: "ortda" hisobi **bugundan**
   * boshlanadi (ya'ni hech kim ortda emas) va eski o'qishlar
   * sanalmaydi. Prodga chiqishda operator shu kunni yozadi
   * (`PROD_MIGRATSIYA.md`).
   */
  startDate: string | null;
}

export const DEFAULT_YEARLY_CHALLENGE: YearlyChallengeRules = {
  year: 2026,
  title: { uz: '{year} marafoni · {target} kitob' },
  defaultTargetBooks: 24,
  userCanChangeTarget: false,
  targetOptions: [12, 24, 36, 52],
  countsAudio: true,
  completionBadgeCode: 'MARATHONER',
  targetsByYear: { '2026': 4 },
  startDate: null,
};

/**
 * `yearlyChallenge` sozlamasini tekshirilgan qoidalarga
 * aylantiradi.
 *
 * Maydon bo'yicha tiklanadi: adminning bitta xato yozuvi
 * marafonni butunlay o'chirib qo'ymasligi kerak.
 */
export function parseYearlyChallenge(raw: unknown): YearlyChallengeRules {
  // Massiv ham, `title` obyekti ham nusxalanadi: chaqiruvchi
  // shablonga `{year}` ni joyida almashtirsa, umumiy standart
  // butun jarayon uchun buzilardi.
  const result: YearlyChallengeRules = {
    ...DEFAULT_YEARLY_CHALLENGE,
    targetOptions: [...DEFAULT_YEARLY_CHALLENGE.targetOptions],
    title: DEFAULT_YEARLY_CHALLENGE.title ? { ...DEFAULT_YEARLY_CHALLENGE.title } : null,
    targetsByYear: { ...DEFAULT_YEARLY_CHALLENGE.targetsByYear },
  };
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return result;
  }
  const entry = raw as Record<string, any>;

  if (Number.isInteger(entry.year) && entry.year >= 2000 && entry.year <= 2200) {
    result.year = entry.year;
  }
  if (
    Number.isInteger(entry.defaultTargetBooks) &&
    entry.defaultTargetBooks >= 1 &&
    entry.defaultTargetBooks <= 365
  ) {
    result.defaultTargetBooks = entry.defaultTargetBooks;
  }
  if (typeof entry.userCanChangeTarget === 'boolean') {
    result.userCanChangeTarget = entry.userCanChangeTarget;
  }
  if (typeof entry.countsAudio === 'boolean') {
    result.countsAudio = entry.countsAudio;
  }
  if (Array.isArray(entry.targetOptions)) {
    const options = entry.targetOptions.filter(
      (option: unknown) => Number.isInteger(option) && (option as number) >= 1,
    );
    if (options.length > 0) {
      result.targetOptions = options as number[];
    }
  }
  if (typeof entry.completionBadgeCode === 'string' && entry.completionBadgeCode.trim() !== '') {
    result.completionBadgeCode = entry.completionBadgeCode.trim();
  } else if (entry.completionBadgeCode === null) {
    result.completionBadgeCode = null;
  }
  if (entry.targetsByYear && typeof entry.targetsByYear === 'object') {
    const targets: Record<string, number> = {};
    for (const [year, value] of Object.entries(entry.targetsByYear)) {
      // Kalit — yil, qiymat — maqsad. Xato yozuv butun xaritani
      // emas, faqat o'sha yilni tushiradi.
      if (!/^\d{4}$/.test(year)) continue;
      if (Number.isInteger(value) && (value as number) >= 1 && (value as number) <= 365) {
        targets[year] = value as number;
      }
    }
    result.targetsByYear = targets;
  }
  if (typeof entry.startDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(entry.startDate)) {
    result.startDate = entry.startDate;
  } else if (entry.startDate === null) {
    result.startDate = null;
  }
  const title = parseText(entry.title);
  if (title !== null) {
    result.title = title;
  }
  return result;
}

function parseText(raw: unknown): LocalizedText | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return null;
  }
  const entry = raw as Record<string, unknown>;
  return typeof entry.uz === 'string' && entry.uz !== '' ? (entry as LocalizedText) : null;
}

/**
 * Amaldagi marafon yili.
 *
 * Sozlamadagi yil o'tib ketgan bo'lsa joriy yil olinadi: admin
 * 1-yanvarda qiymatni yangilamasa, marafon eski yilda muzlab
 * qolar va yangi yilda o'qilgan hech narsa sanalmasdi.
 */
export function effectiveYear(rules: YearlyChallengeRules, today: Date = new Date()): number {
  return Math.max(rules.year, today.getUTCFullYear());
}

/**
 * Shu yil uchun maqsad.
 *
 * `targetsByYear` da yozilgani ustun (2026 — mini-marafon, 4
 * kitob), bo'lmasa `defaultTargetBooks`. **Bitta joyda**: nishon
 * sharti (`YEARLY_CHALLENGE_DONE`) va karta progressi bir xil
 * sondan kelishi kerak — aks holda karta "0 / 4" ni ko'rsatib,
 * nishon 24 tani talab qilardi.
 */
export function targetForYear(rules: YearlyChallengeRules, year: number): number {
  // `?.` ataylab: nishon o'lchovi shu funksiyani chaqiradi va
  // maydoni to'liq bo'lmagan obyekt (eski sozlama yoki qisman
  // stub) kelsa, butun gamifikatsiya oqimi `TypeError` bilan
  // yiqilardi.
  return rules.targetsByYear?.[String(year)] ?? rules.defaultTargetBooks;
}

/** `GET /me/challenges/yearly` javobi (§3.9). */
export interface YearlyChallengeView {
  year: number;
  targetBooks: number;
  finishedBooks: number;
  expectedByToday: number;
  /** Manfiy — rejadan ortda. */
  aheadBy: number;
  completed: boolean;
  /** Q10: maqsad hammaga bir xil, shuning uchun hozircha doim `false`. */
  isCustomTarget: boolean;
}

/**
 * Marafon holatini hisoblaydi (§3.9).
 *
 * `expectedByToday` **oyna ichida** hisoblanadi: oyna boshi —
 * `max(1-yanvar, launch kuni, foydalanuvchi ro'yxatdan o'tgan
 * kun)`, oxiri — yil oxiri. Ulush shu oynadan olinadi:
 * `floor(target × o'tgan kunlar / oynadagi kunlar)`.
 *
 * Nega: ilgari hisob **1-yanvardan** yurardi va launch oktabr
 * oxirida bo'lgani uchun har bir yangi foydalanuvchi ilovani
 * ochishi bilan "19 ta kitob ortda" ni ko'rardi (24 × 304/365).
 * Oyna bilan birinchi kuni kutilgani 0 ga yaqin bo'ladi va
 * reja yil oxirigacha tekis taqsimlanadi.
 *
 * O'tgan yil so'ralsa butun yil o'tgan deb hisoblanadi, kelasi
 * yilda esa hali hech narsa kutilmaydi — aks holda tugagan
 * yilning "rejasi" bugungi kunga qarab chiqib, foydalanuvchi
 * o'zini abadiy oldinda ko'rardi.
 */
export function yearlyProgress(
  year: number,
  targetBooks: number,
  finishedBooks: number,
  today: Date,
  /** Oyna boshi (`YYYY-MM-DD`) — launch va ro'yxatdan o'tish kuni. */
  windowStart?: string | null,
): YearlyChallengeView {
  const currentYear = today.getUTCFullYear();
  const total = daysInYear(year);
  const startDay = windowStartDay(year, windowStart);
  // Oynadagi **oraliqlar** soni: birinchi kundan oxirgi kungacha.
  // Bo'luvchi sifatida kunlar soni emas, aynan shu olinadi —
  // shunda birinchi kuni kutilgani 0, oxirgi kuni esa butun
  // maqsad bo'ladi.
  const spans = total - startDay;

  // **Tugagan** kunlar sanaladi, bugun emas. Ilgari bugun ham
  // qo'shilardi va qisqa oynada nisbat darhol 1.0 ga tegardi:
  // 31-dekabrda qo'shilgan odam birinchi ochganda "4 ta kitob
  // ortda" ni ko'rardi — tuzatilgan muammoning aynan o'zi.
  const elapsed =
    year < currentYear
      ? spans
      : year > currentYear
        ? 0
        : Math.max(0, Math.min(spans, dayNumber(today) - startDay));

  const expectedByToday =
    targetBooks > 0 && spans > 0 ? Math.floor((targetBooks * elapsed) / spans) : 0;

  return {
    year,
    targetBooks,
    finishedBooks,
    expectedByToday,
    aheadBy: finishedBooks - expectedByToday,
    completed: targetBooks > 0 && finishedBooks >= targetBooks,
    isCustomTarget: false,
  };
}

/** Yil boshidan hisoblangan kun raqami (1 — 1-yanvar). */
export function dayNumber(date: Date): number {
  const start = Date.UTC(date.getUTCFullYear(), 0, 1);
  const current = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
  return Math.floor((current - start) / 86_400_000) + 1;
}

/**
 * Oyna boshining yil ichidagi kun raqami (1 dan).
 *
 * Oyna boshi berilmasa 1-yanvar; boshqa yilga tegishli bo'lsa ham
 * 1-yanvar (masalan launch 2026 da, so'rov 2027 uchun) — aks holda
 * yangi yil eski launch kunidan hisoblanardi.
 */
function windowStartDay(year: number, windowStart?: string | null): number {
  if (!windowStart) return 1;

  const parsed = new Date(`${windowStart}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.getUTCFullYear() !== year) return 1;

  return dayNumber(parsed);
}

export function daysInYear(year: number): number {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0 ? 366 : 365;
}
