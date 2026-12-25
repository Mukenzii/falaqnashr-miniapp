import { AcornCode, EARN_RULE_CODES } from './acorn-code.enum';

/**
 * Bitta yong'oq qoidasi (gamification-core.md §6).
 *
 * Adminka faqat **tahrirlaydi**: kod qo'shmaydi va o'chirmaydi,
 * o'chirish o'rniga `isActive: false`.
 */
export interface EarnRule {
  code: AcornCode;
  amount: number;
  /** Kunlik chegara (`null` — cheksiz). */
  dailyCap: number | null;
  /** Chegara nimada o'lchanadi: berilgan yong'oq yoki hodisalar soni. */
  capUnit: 'AMOUNT' | 'COUNT';
  countsForLeaderboard: boolean;
  isActive: boolean;
  params: Record<string, unknown>;
}

/**
 * Standart qoidalar — sozlama saqlanmagan yoki buzuq bo'lganda.
 *
 * Qiymatlar dizayndan (`Gamification.dc.html: earn[]`, §3.5
 * jadvali). Zaxira bo'lmasa, sozlamadagi bitta xato butun
 * gamifikatsiyani to'xtatib qo'yardi.
 *
 * `countsForLeaderboard` **faqat faollikda** `true`
 * (§3.14, Qaror Q4): `ACTIVE_MINUTE`, `CHAPTER_FINISHED`,
 * `DAILY_GOAL`, `STREAK_7`, `BOOK_FINISHED`. Sharh, iqtibos,
 * taklif, nishon bonusi, obuna va sovrin yong'og'i reytingga
 * kirmaydi — aks holda bir martalik "+1 000 bonus yong'oq"
 * yoki "+50 taklif" davr reytingini o'qish vaqtisiz ham
 * ko'tarib yuborardi.
 */
export const DEFAULT_EARN_RULES: Readonly<Record<AcornCode, EarnRule>> = Object.freeze({
  [AcornCode.ACTIVE_MINUTE]: rule(AcornCode.ACTIVE_MINUTE, 1, { dailyCap: 60 }),
  // Kunlik chegara **bor**: bob tugatish yagona o'qishdan keladigan
  // chegarasiz manba edi. Varaqlash signali mijozdan keladi (§4.4),
  // ya'ni skript bilan yasash mumkin — `ACTIVE_MINUTE` da bu kuniga
  // 60 yong'oq bilan cheklangan, bu yerda esa yuzlab bo'lardi.
  // 20 bob/kun — eng qizg'in o'quvchi uchun ham keng zaxira.
  [AcornCode.CHAPTER_FINISHED]: rule(AcornCode.CHAPTER_FINISHED, 5, {
    dailyCap: 20,
    capUnit: 'COUNT',
  }),
  [AcornCode.DAILY_GOAL]: rule(AcornCode.DAILY_GOAL, 10),
  [AcornCode.STREAK_7]: rule(AcornCode.STREAK_7, 30, { params: { everyNDays: 7 } }),
  // Kunlik chegara: bir kunda uchtadan ortiq kitob tugatish
  // haqiqiy o'quvchida bo'lmaydi, soxta vaqt yozishda esa bu
  // eng qimmat qoida (50 yong'oq) chegarasiz manbaga aylanardi.
  [AcornCode.BOOK_FINISHED]: rule(AcornCode.BOOK_FINISHED, 50, {
    params: { thresholdPercent: 95 },
    dailyCap: 3,
    capUnit: 'COUNT',
  }),
  [AcornCode.REVIEW]: rule(AcornCode.REVIEW, 15, {
    countsForLeaderboard: false,
    params: { minChars: 20, requiresModeration: true },
  }),
  [AcornCode.HIGHLIGHT]: rule(AcornCode.HIGHLIGHT, 2, {
    dailyCap: 10,
    capUnit: 'COUNT',
    countsForLeaderboard: false,
    // `minChars` **ko'rsatiladi**, garchi kodda ham standarti bor:
    // §3.26 uni adminka maydoni deb yozadi, bo'sh `params` esa
    // uni ro'yxatda umuman ko'rsatmas va admin kalitni ko'rmay
    // yozishi kerak bo'lardi. Qisqa matn rad etilmaydi — faqat
    // yong'oq berilmaydi.
    params: { minChars: 15 },
  }),
  [AcornCode.INVITE]: rule(AcornCode.INVITE, 50, {
    countsForLeaderboard: false,
    params: { inviteeMinMinutes: 10, monthlyCap: 10 },
  }),
  [AcornCode.BADGE_UNLOCKED]: rule(AcornCode.BADGE_UNLOCKED, 20, {
    countsForLeaderboard: false,
  }),
  [AcornCode.SUBSCRIPTION_PURCHASED]: rule(AcornCode.SUBSCRIPTION_PURCHASED, 100, {
    countsForLeaderboard: false,
  }),
  [AcornCode.LEADERBOARD_PRIZE]: rule(AcornCode.LEADERBOARD_PRIZE, 1000, {
    countsForLeaderboard: false,
  }),
} as Record<AcornCode, EarnRule>);

function rule(code: AcornCode, amount: number, over: Partial<EarnRule> = {}): EarnRule {
  return {
    code,
    amount,
    dailyCap: null,
    capUnit: 'AMOUNT',
    countsForLeaderboard: true,
    isActive: true,
    params: {},
    ...over,
  };
}

/**
 * `earnRules` sozlamasini o'qiydi.
 *
 * Qiymat **massiv** (qaror D1, `progress-rules.ts` ham shunday
 * o'qiydi) va so'zma-so'z saqlanadi (D4), shuning uchun har maydon
 * alohida tekshiriladi: noma'lum kod, manfiy miqdor yoki yaroqsiz
 * tur jimgina standart bilan almashadi.
 */
export function parseEarnRules(raw: unknown): Record<AcornCode, EarnRule> {
  // Standartlardan **nusxa** olinadi: `Object.freeze` sayoz, ya'ni
  // ichki obyektlar o'zgaruvchan. Havola qaytarilsa, bitta
  // chaqiruvchining `rules[code].isActive = false` deyishi butun
  // jarayon uchun standartni buzardi.
  const result: Record<string, EarnRule> = Object.fromEntries(
    Object.entries(DEFAULT_EARN_RULES).map(([code, value]) => [
      code,
      { ...value, params: { ...value.params } },
    ]),
  );
  if (!Array.isArray(raw)) {
    return result as Record<AcornCode, EarnRule>;
  }

  for (const item of raw) {
    const entry = item && typeof item === 'object' ? (item as Record<string, unknown>) : null;
    const code = entry?.code;
    if (typeof code !== 'string' || !(EARN_RULE_CODES as readonly string[]).includes(code)) {
      continue;
    }

    const base = DEFAULT_EARN_RULES[code as AcornCode];
    result[code] = {
      code: code as AcornCode,
      amount: nonNegativeInt(entry?.amount) ?? base.amount,
      dailyCap:
        entry?.dailyCap === null ? null : (nonNegativeInt(entry?.dailyCap) ?? base.dailyCap),
      // Standart saqlanadi: admin faqat `amount` ni tahrirlab
      // yuborsa, `HIGHLIGHT` ning `COUNT` chegarasi `AMOUNT` ga
      // aylanib, "kuniga 10 ta iqtibos" "kuniga 10 yong'oq" bo'lib
      // qolardi.
      capUnit:
        entry?.capUnit === 'COUNT' || entry?.capUnit === 'AMOUNT' ? entry.capUnit : base.capUnit,
      countsForLeaderboard:
        typeof entry?.countsForLeaderboard === 'boolean'
          ? entry.countsForLeaderboard
          : base.countsForLeaderboard,
      isActive: typeof entry?.isActive === 'boolean' ? entry.isActive : base.isActive,
      // Parametrlar birlashtiriladi: admin bittasini yozib, qolganini
      // tushirib qoldirsa, standart qiymat yo'qolmasin.
      params: { ...base.params, ...(asRecord(entry?.params) ?? {}) },
    };
  }

  return result as Record<AcornCode, EarnRule>;
}

/**
 * Qoidaning sonli parametri (yo'q yoki yaroqsiz bo'lsa — standart).
 *
 * `nonNegativeInt` dagi kabi tur oldindan tekshiriladi:
 * `Number(null)` va `Number('')` nolga aylanadi, ya'ni admin
 * `thresholdPercent` maydonini tozalab qo'ysa, har kitob 0% da
 * "tugatilgan" bo'lib, birinchi ochishdayoq 50 yong'oq berilardi.
 */
export function ruleParam(rule: EarnRule, name: string, fallback: number): number {
  const value = rule.params[name];
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/**
 * Faqat **son** qabul qilinadi.
 *
 * `Number(null)`, `Number('')` va `Number([])` nolga aylanadi —
 * ya'ni sozlamada qiymat ko'rsatilmagan bo'lsa, qoida jimgina
 * "0 yong'oq" bo'lib qolardi. Shuning uchun tur oldindan
 * tekshiriladi.
 */
function nonNegativeInt(value: unknown): number | null {
  if (typeof value !== 'number') {
    return null;
  }
  return Number.isInteger(value) && value >= 0 ? value : null;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}
