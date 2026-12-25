/** Hafta kuni — muzlatgich qaysi kuni beriladi (`streak` sozlamasi). */
export type Weekday = 'MON' | 'TUE' | 'WED' | 'THU' | 'FRI' | 'SAT' | 'SUN' | 'NONE';

const WEEKDAYS: readonly Weekday[] = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN', 'NONE'];

/** Kun "bajarilgan" deb hisoblanishi sharti. */
export type DayCountsWhen = 'GOAL_MET' | 'ANY_ACTIVITY';

/** `streak` sozlamasi (gamification-core.md §8). */
export interface StreakRules {
  dayCountsWhen: DayCountsWhen;
  freezeGrantWeekday: Weekday;
  freezeGrantAmount: number;
  freezeMaxStored: number;
  freezeAutoUse: boolean;
  /** Q8: sovg'adan kelgan muzlatgich ham `freezeMaxStored` ga bo'ysunadi. */
  rewardFreezesRespectCap: boolean;
  /** `false`: muzlatilgan kun seriyani saqlaydi, lekin uzaytirmaydi. */
  frozenDayExtendsStreak: boolean;
  showBestStreakOnLoss: boolean;
  calendarMonthsBack: number;
}

export const DEFAULT_STREAK_RULES: StreakRules = {
  dayCountsWhen: 'GOAL_MET',
  freezeGrantWeekday: 'MON',
  freezeGrantAmount: 1,
  freezeMaxStored: 2,
  freezeAutoUse: true,
  rewardFreezesRespectCap: true,
  frozenDayExtendsStreak: false,
  showBestStreakOnLoss: true,
  calendarMonthsBack: 12,
};

const INT_RANGES: Readonly<Record<string, { min: number; max: number }>> = {
  freezeGrantAmount: { min: 0, max: 3 },
  freezeMaxStored: { min: 0, max: 10 },
  calendarMonthsBack: { min: 1, max: 60 },
};

const BOOLEANS = [
  'freezeAutoUse',
  'rewardFreezesRespectCap',
  'frozenDayExtendsStreak',
  'showBestStreakOnLoss',
] as const;

/**
 * `streak` sozlamasini tekshirilgan qoidalarga aylantiradi.
 *
 * Qiymat bazada so'zma-so'z saqlanadi (D4), shuning uchun har maydon
 * alohida tekshiriladi va yaroqsizi standart bilan almashtiriladi:
 * adminning bitta xato yozuvi butun seriya hisobini buzmasligi kerak.
 */
export function parseStreakRules(raw: unknown): StreakRules {
  const result: StreakRules = { ...DEFAULT_STREAK_RULES };
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return result;
  }
  const entry = raw as Record<string, unknown>;

  if (entry.dayCountsWhen === 'GOAL_MET' || entry.dayCountsWhen === 'ANY_ACTIVITY') {
    result.dayCountsWhen = entry.dayCountsWhen;
  }
  if (WEEKDAYS.includes(entry.freezeGrantWeekday as Weekday)) {
    result.freezeGrantWeekday = entry.freezeGrantWeekday as Weekday;
  }
  for (const [key, { min, max }] of Object.entries(INT_RANGES)) {
    const value = entry[key];
    if (typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max) {
      (result as unknown as Record<string, number>)[key] = value;
    }
  }
  for (const key of BOOLEANS) {
    if (typeof entry[key] === 'boolean') {
      result[key] = entry[key] as boolean;
    }
  }

  // Berish miqdori zaxira chegarasidan oshmasin: aks holda har
  // dushanba beriladigan 3 ta muzlatgichdan 2 tasi jimgina
  // yo'qolib, admin sababini tushunmasdi.
  if (result.freezeGrantAmount > result.freezeMaxStored) {
    result.freezeGrantAmount = result.freezeMaxStored;
  }
  return result;
}
