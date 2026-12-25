import { AutoFlagRules, DEFAULT_AUTO_FLAG_RULES, parseAutoFlagRules } from './auto-flag-rules';

/**
 * Anti-cheat sozlamalari (gamification-core.md §5, BACKEND_API §4.4).
 *
 * Kalit **faqat server** uchun: ilovaga chiqmaydi. Barcha hisob
 * serverda bajariladi va ilova yuborgan `acorns`/`minutes` kabi
 * qiymatlar qabul qilinmaydi (§4.1).
 */
export interface AntiCheatRules {
  /** Avtomatik signal qoidalari (`moderation.md` §3.7.1). */
  autoFlagRules: AutoFlagRules;
  /** E-kitob daqiqasi faqat shu oyna ichida sahifa o'tishi bo'lsa. */
  ebookPageTurnWindowSec: number;
  /** Bundan tez varaqlangan sahifa hisoblanmaydi. */
  minSecondsPerPage: number;
  heartbeatIntervalSec: number;
  audioRequiresPlaying: boolean;
  /** `false` — fonda ochiq qolgan e-kitob hisoblanmaydi. */
  backgroundCounts: boolean;
  maxPlaybackRateCounted: number;
  maxDailyMinutes: number;
  maxClientClockSkewMin: number;
  maxOfflineEventAgeDays: number;
  /**
   * Oflayn navbat (`POST /activity/sessions/batch`) qancha kun
   * orqaga **yangi faollik yoza oladi** (§4.6).
   *
   * `maxOfflineEventAgeDays` dan alohida: u — qurilma soatining
   * aqlliligi chegarasi, bu esa **iqtisodiy** chegara. Kunlik
   * chegaralar (`ACTIVE_MINUTE.dailyCap`, `maxDailyMinutes`,
   * `DAILY_GOAL`) kun kaliti bo'yicha hisoblangani uchun har
   * orqadagi kun **to'liq yangi** chegara oladi: 30 kunlik
   * zaxira bilan bitta so'rov ~2000 yong'oq va 30 kunlik seriya
   * yasab berardi. Yong'oqlar haqiqiy sovrinlarga almashtirilgani
   * uchun bu kosmetik xato emas.
   *
   * Standart 3 kun — `lateEventStreakWindowHours` (72 soat) bilan
   * bir xil raqam: seriya o'zgara oladigan oyna bilan yong'oq
   * berila oladigan oyna ajralib qolmasligi kerak. Shu chegara
   * bilan foydalanuvchi har haqiqiy kunda ko'pi bilan bitta
   * yangi kunni to'ldira oladi (qolganlari allaqachon
   * `activity_intervals` va kunlik chegaralar bilan band).
   */
  maxOfflineBackfillDays: number;
  /** Sessiya `end` siz shuncha jim tursa, server uni o'zi yopadi. */
  sessionIdleTimeoutSec: number;
  /** Bob tugadi deyish uchun bob oralig'ining qancha qismi o'qilgan bo'lsin. */
  minChapterCoverage: number;
  /** Kitob tugadi deyish uchun kutilgan vaqtning qancha ulushi sarflansin. */
  minFinishShare: number;
  /**
   * E-kitobning kutilgan o'qish vaqti noma'lum bo'lsa, bir sahifaga
   * qancha soniya deb hisoblansin.
   *
   * `charsPerMinute` ning **o'rniga** keldi: §4.3 kutilgan vaqtni
   * EPUB toza matni uzunligidan hisoblashni aytadi, lekin loyihada
   * matn uzunligi hech qayerda saqlanmaydi (`content.processor.ts`
   * uni yozmaydi), ya'ni o'sha sozlama o'qilmas va o'zgartirgan
   * admin ta'sir bo'lmaganini tushunmasdi — faylning yuqorisidagi
   * `previewCounts` bilan bir xil sabab. Sahifalar soni esa
   * `book_editions.pageCount` da bor.
   *
   * Standart 72 s = 1.2 daqiqa — §3.18 dagi `pageCount × 1.2`
   * taxmini bilan **ataylab bir xil** (`library.service.ts`
   * "qancha qoldi" ni shu bilan hisoblaydi). Ikki joyda bitta
   * kitob uchun turlicha uzunlik chiqmasligi kerak.
   */
  ebookSecondsPerPage: number;
}

/**
 * `previewCounts` (gamification-core.md §5) **ataylab yo'q**: Q16
 * qoidasi tuzilmaviy bajariladi — sessiya `AccessService` orqali
 * ochiladi, namuna (preview) esa kirish huquqi bermaydi, ya'ni
 * preview sessiyasi umuman yaratilmaydi. Sozlama o'qilsa, uni
 * o'zgartirgan admin ta'sir bo'lmaganini tushunmasdi.
 */
export const DEFAULT_ANTI_CHEAT: Readonly<AntiCheatRules> = Object.freeze({
  ebookPageTurnWindowSec: 180,
  minSecondsPerPage: 6,
  heartbeatIntervalSec: 60,
  audioRequiresPlaying: true,
  backgroundCounts: false,
  maxPlaybackRateCounted: 2,
  maxDailyMinutes: 960,
  maxClientClockSkewMin: 5,
  maxOfflineEventAgeDays: 30,
  maxOfflineBackfillDays: 3,
  sessionIdleTimeoutSec: 300,
  minChapterCoverage: 0.5,
  minFinishShare: 0.3,
  ebookSecondsPerPage: 72,
  autoFlagRules: DEFAULT_AUTO_FLAG_RULES,
});

/**
 * Har maydonning ruxsat etilgan oralig'i va turi
 * (gamification-core.md §5).
 *
 * `int` maydonga kasr kelsa rad etiladi: `maxDailyMinutes: 0.5`
 * kabi qiymat jimgina qabul qilinsa, chegara amalda yo'qolardi.
 */
const RANGES: Readonly<Record<string, { min: number; max: number; integer: boolean }>> = {
  ebookPageTurnWindowSec: { min: 30, max: 900, integer: true },
  minSecondsPerPage: { min: 0, max: 60, integer: true },
  heartbeatIntervalSec: { min: 15, max: 300, integer: true },
  maxPlaybackRateCounted: { min: 1, max: 4, integer: false },
  maxDailyMinutes: { min: 60, max: 1440, integer: true },
  maxClientClockSkewMin: { min: 0, max: 60, integer: true },
  maxOfflineEventAgeDays: { min: 1, max: 90, integer: true },
  maxOfflineBackfillDays: { min: 1, max: 30, integer: true },
  sessionIdleTimeoutSec: { min: 60, max: 3600, integer: true },
  minChapterCoverage: { min: 0, max: 1, integer: false },
  minFinishShare: { min: 0, max: 1, integer: false },
  ebookSecondsPerPage: { min: 10, max: 600, integer: true },
};

/**
 * Sozlamani o'qiydi.
 *
 * Qiymat so'zma-so'z saqlanadi (D4), shuning uchun har maydon
 * alohida tekshiriladi va oraliqdan chiqqani standart bilan
 * almashadi: buzuq konfiguratsiya anti-cheat'ni o'chirib
 * qo'ymasligi kerak — aks holda chegaralar jimgina yo'qolardi.
 */
export function parseAntiCheat(raw: unknown): AntiCheatRules {
  const entry = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const result = { ...DEFAULT_ANTI_CHEAT } as AntiCheatRules;

  for (const [key, { min, max, integer }] of Object.entries(RANGES)) {
    const value = entry[key];
    if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) {
      continue;
    }
    if (integer && !Number.isInteger(value)) {
      continue;
    }
    (result as unknown as Record<string, number>)[key] = value;
  }

  for (const key of ['audioRequiresPlaying', 'backgroundCounts'] as const) {
    if (typeof entry[key] === 'boolean') {
      result[key] = entry[key];
    }
  }

  result.autoFlagRules = parseAutoFlagRules(entry.autoFlagRules);

  // Zaxira oynasi mutlaq oynadan oshmaydi: aks holda admin
  // `maxOfflineEventAgeDays` ni qisqartirib, chegarani
  // qisqartirdim deb o'ylardi — amalda esa qattiqrog'i
  // `maxOfflineBackfillDays` bo'lib qolardi.
  if (result.maxOfflineBackfillDays > result.maxOfflineEventAgeDays) {
    result.maxOfflineBackfillDays = result.maxOfflineEventAgeDays;
  }

  return result;
}
