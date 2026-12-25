import { DayKey } from './day-key';
import { DayFacts, recentDayKeys, weekdayLabel } from './streak-view';

/** Statistika davri (§3.8) — qiymatlar kichik harfda (ilova shunday yuboradi). */
export type StatsPeriod = 'week' | 'month' | 'year';

/** `YYYY-MM`. */
export type MonthKey = string;

/**
 * Davr uzunligi (2026-10-19 aniqlashtirilishi): kalendar oyi/yili
 * emas, **sirpanuvchi** oraliq — bugun har doim oxirgi ustun.
 */
const DAY_BUCKETS: Readonly<Record<'week' | 'month', number>> = { week: 7, month: 30 };
const YEAR_BUCKETS = 12;

/** Kunlik ustun (`week`, `month`). */
export interface DayBucket {
  key: DayKey;
  label: string;
  minutes: number;
  goalMet: boolean;
}

/** Oylik ustun (`year`) — `minutes` **yuborilmaydi** (§3.8). */
export interface MonthBucket {
  key: MonthKey;
  label: string;
  avgMinutesPerDay: number;
  goalMet: boolean;
}

export function monthOf(key: DayKey): MonthKey {
  return key.slice(0, 7);
}

/** Oydagi kunlar soni. */
export function daysInMonth(month: MonthKey): number {
  const [year, index] = month.split('-').map(Number);
  // UTC'da 0-kun — oldingi oyning oxirgi kuni.
  return new Date(Date.UTC(year, index, 0)).getUTCDate();
}

/** `today` ni o'z ichiga olgan `count` ta oy (o'suvchi tartibda). */
export function recentMonths(today: DayKey, count: number): MonthKey[] {
  const [year, index] = monthOf(today).split('-').map(Number);
  const months: MonthKey[] = [];
  for (let back = count - 1; back >= 0; back -= 1) {
    const date = new Date(Date.UTC(year, index - 1 - back, 1));
    months.push(date.toISOString().slice(0, 7));
  }
  return months;
}

/** Davrning kun kalitlari — `year` uchun bo'sh. */
export function periodDayKeys(period: StatsPeriod, today: DayKey): DayKey[] {
  return period === 'year' ? [] : recentDayKeys(today, DAY_BUCKETS[period]);
}

/** Davrning oy kalitlari — faqat `year` uchun. */
export function periodMonthKeys(period: StatsPeriod, today: DayKey): MonthKey[] {
  return period === 'year' ? recentMonths(today, YEAR_BUCKETS) : [];
}

/**
 * Kunlik ustunlar.
 *
 * `goalMet` — o'sha kun uchun amal qilgan maqsad bo'yicha
 * (`daily_activity.goalMet`), bugungi maqsad bo'yicha emas: maqsadni
 * ko'targan odamning o'tgan kunlari qayta "bajarilmagan" bo'lib
 * qolmasligi kerak. Yozuvi yo'q kun — 0 daqiqa.
 */
export function dayBuckets(
  keys: readonly DayKey[],
  byDay: ReadonlyMap<DayKey, DayFacts>,
  labelOf: (key: DayKey) => string,
): DayBucket[] {
  return keys.map((key) => {
    const facts = byDay.get(key);
    return {
      key,
      label: labelOf(key),
      minutes: facts?.minutes ?? 0,
      goalMet: facts?.goalMet ?? false,
    };
  });
}

/** `week` — hafta kuni (`Du`), `month` — oy kuni (`14`). */
export function dayLabeler(period: StatsPeriod): (key: DayKey) => string {
  return period === 'week' ? weekdayLabel : (key) => String(Number(key.slice(8, 10)));
}

/**
 * Oylik ustunlar.
 *
 * `avgMinutesPerDay` — oyning **o'tgan** kunlariga bo'linadi: joriy
 * oy 3-kunida bo'lsa 31 ga bo'lish o'rtachani uch barobar
 * pasaytirar va ilova ustunni doim maqsad chizig'idan past
 * chizardi. `goalMet = avgMinutesPerDay >= goalMinutes`.
 */
export function monthBuckets(
  months: readonly MonthKey[],
  minutesByMonth: ReadonlyMap<MonthKey, number>,
  today: DayKey,
  goalMinutes: number,
): MonthBucket[] {
  const currentMonth = monthOf(today);
  return months.map((key) => {
    const total = minutesByMonth.get(key) ?? 0;
    const days = key === currentMonth ? Number(today.slice(8, 10)) : daysInMonth(key);
    const average = days > 0 ? Math.round(total / days) : 0;
    return {
      key,
      label: String(Number(key.slice(5, 7))),
      avgMinutesPerDay: average,
      goalMet: goalMinutes > 0 && average >= goalMinutes,
    };
  });
}
