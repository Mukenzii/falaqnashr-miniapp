import {
  DayKey,
  dayKeyDiff,
  dayKeyStart,
  shiftDayKey,
  toDayKey,
} from '@modules/gamification/day-key';

/**
 * Reyting davrlari (BACKEND_API.md §3.14, social.md §4.3).
 *
 * Davr — **kun kalitlari oralig'i**, alohida vaqt hisobi emas:
 * davr chegarasi (`resetTime`, 03:00 Toshkent) kun chegarasi bilan
 * bir xil, ya'ni `day-key.ts` allaqachon to'g'ri javob beradi va
 * ochko so'rovi indekslangan `day_key` ustuni bo'yicha ketadi.
 */
export type LeaderboardPeriod = 'WEEK' | 'MONTH' | 'YEAR';

export const LEADERBOARD_PERIODS: readonly LeaderboardPeriod[] = ['WEEK', 'MONTH', 'YEAR'];

/** Hafta qaysi kundan boshlanadi (`leaderboards.weekStartsOn`). */
export type WeekStart = 'MON' | 'SUN';

export interface PeriodRange {
  period: LeaderboardPeriod;
  /** `2026-W42` · `2026-10` · `2026`. */
  periodKey: string;
  /** Birinchi kun kaliti (shu kun ham kiradi). */
  startDay: DayKey;
  /** Oxirgi kun kaliti (shu kun ham kiradi). */
  endDay: DayKey;
  /** Boshlanish momenti (UTC) — `startDay` ning 03:00 i. */
  startsAt: Date;
  /** Tugash momenti (UTC, **chegara kirmaydi**) — `endDay` dan keyingi 03:00. */
  endsAt: Date;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** `instant` tushadigan davr. */
export function periodOf(
  period: LeaderboardPeriod,
  instant: Date,
  weekStartsOn: WeekStart = 'MON',
): PeriodRange {
  return rangeFromDay(period, toDayKey(instant), weekStartsOn);
}

/**
 * Kalit bo'yicha davr; kalit shakli buzuq bo'lsa `null`.
 *
 * Mijoz `periodKey` ni so'rov parametri sifatida yuboradi, ya'ni
 * qiymat ishonchsiz: `2026-W99` yoki `0000-13` kabi yozuv
 * tasodifiy oraliqqa aylanib ketmasligi kerak.
 */
export function periodByKey(
  period: LeaderboardPeriod,
  periodKey: string,
  weekStartsOn: WeekStart = 'MON',
): PeriodRange | null {
  const anchor = anchorOfKey(period, periodKey, weekStartsOn);
  if (!anchor) return null;

  const range = rangeFromDay(period, anchor, weekStartsOn);
  // Qayta yig'ilgan kalit berilganiga teng bo'lmasa, kalit
  // mavjud davrni ko'rsatmayapti (masalan `2026-W53`).
  return range.periodKey === periodKey ? range : null;
}

/** Oldingi davr (trend va "kecha yopilgan o'rin" uchun). */
export function previousPeriod(range: PeriodRange, weekStartsOn: WeekStart = 'MON'): PeriodRange {
  return rangeFromDay(range.period, shiftDayKey(range.startDay, -1), weekStartsOn);
}

/**
 * Davr tugashiga necha kun qoldi (bugungi kun ham sanaladi).
 *
 * Ilova "3 kun qoldi" deb yozadi, ya'ni soat emas, kun kerak.
 */
export function remainingDays(range: PeriodRange, now: Date = new Date()): number {
  return Math.max(0, dayKeyDiff(toDayKey(now), range.endDay) + 1);
}

function rangeFromDay(
  period: LeaderboardPeriod,
  day: DayKey,
  weekStartsOn: WeekStart,
): PeriodRange {
  const [startDay, endDay] = bounds(period, day, weekStartsOn);
  return {
    period,
    periodKey: keyOf(period, startDay, weekStartsOn),
    startDay,
    endDay,
    startsAt: dayKeyStart(startDay),
    endsAt: dayKeyStart(shiftDayKey(endDay, 1)),
  };
}

function bounds(period: LeaderboardPeriod, day: DayKey, weekStartsOn: WeekStart): [DayKey, DayKey] {
  if (period === 'WEEK') {
    const start = shiftDayKey(day, -weekOffset(day, weekStartsOn));
    return [start, shiftDayKey(start, 6)];
  }
  const [year, month] = day.split('-');
  if (period === 'MONTH') {
    const start = `${year}-${month}-01`;
    return [start, shiftDayKey(nextMonthStart(Number(year), Number(month)), -1)];
  }
  return [`${year}-01-01`, `${year}-12-31`];
}

/** Kun hafta boshidan necha kun uzoqda. */
function weekOffset(day: DayKey, weekStartsOn: WeekStart): number {
  // `getUTCDay()`: 0 — yakshanba.
  const weekday = new Date(`${day}T00:00:00.000Z`).getUTCDay();
  return weekStartsOn === 'SUN' ? weekday : mondayOffset(day);
}

/** Dushanbadan sanalgan hafta kuni (0 — dushanba). */
function mondayOffset(day: DayKey): number {
  return (new Date(`${day}T00:00:00.000Z`).getUTCDay() + 6) % 7;
}

function nextMonthStart(year: number, month: number): DayKey {
  const nextYear = month === 12 ? year + 1 : year;
  const nextMonth = month === 12 ? 1 : month + 1;
  return `${pad(nextYear, 4)}-${pad(nextMonth, 2)}-01`;
}

function keyOf(period: LeaderboardPeriod, startDay: DayKey, weekStartsOn: WeekStart): string {
  if (period === 'MONTH') return startDay.slice(0, 7);
  if (period === 'YEAR') return startDay.slice(0, 4);

  // ISO hafta **payshanba** bo'yicha raqamlanadi va uning yili
  // kalendar yilidan farq qilishi mumkin (1-yanvar yakshanba
  // bo'lsa, u o'tgan yilning 52-haftasi). Ikkala rejimda ham
  // kalit shu haftaning payshanbasidan olinadi — `anchorOfKey`
  // aynan shuni teskari aylantiradi.
  const [isoYear, isoWeek] = isoWeekOf(weekThursday(startDay, weekStartsOn));
  return `${pad(isoYear, 4)}-W${pad(isoWeek, 2)}`;
}

/** Kun kalitining ISO hafta yili va raqami. */
/** Haftaning payshanbasi: dushanbadan +3, yakshanbadan +4. */
function weekThursday(startDay: DayKey, weekStartsOn: WeekStart): DayKey {
  return shiftDayKey(startDay, weekStartsOn === 'SUN' ? 4 : 3);
}

function isoWeekOf(day: DayKey): [number, number] {
  const date = new Date(`${day}T00:00:00.000Z`);
  // Shu haftaning payshanbasi — ISO yilini o'sha belgilaydi.
  // Dushanbadan sanalgan hafta kuni (0 — dushanba).
  const weekday = (date.getUTCDay() + 6) % 7;
  const thursday = new Date(date.getTime() + (3 - weekday) * DAY_MS);
  const isoYear = thursday.getUTCFullYear();
  const firstThursday = Date.UTC(isoYear, 0, 4);
  const firstMonday = firstThursday - ((new Date(firstThursday).getUTCDay() + 6) % 7) * DAY_MS;
  return [isoYear, Math.round((thursday.getTime() - firstMonday) / (7 * DAY_MS)) + 1];
}

/** Kalitdan davrga tegishli bitta kunni oladi. */
function anchorOfKey(
  period: LeaderboardPeriod,
  periodKey: string,
  weekStartsOn: WeekStart,
): DayKey | null {
  // Yil chegarasi: `0000` kabi qiymat shaklan to'g'ri, lekin
  // Postgres uni `date` ga o'gira olmaydi va 400 o'rniga 500
  // qaytardi. Gamifikatsiya 2020 dan oldin ham, 2100 dan keyin
  // ham ishlamaydi.
  if (period === 'YEAR') {
    return isYear(periodKey) ? `${periodKey}-01-01` : null;
  }
  if (period === 'MONTH') {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(periodKey) || !isYear(periodKey.slice(0, 4))) return null;
    return `${periodKey}-01`;
  }
  const match = /^(\d{4})-W(\d{2})$/.exec(periodKey);
  if (!match || !isYear(match[1])) return null;

  const week = Number(match[2]);
  if (week < 1 || week > 53) return null;

  // `keyOf` ning **aniq teskarisi**: kalit shu haftaning
  // payshanbasidan olinadi, demak avval ISO haftaning
  // payshanbasini topamiz, keyin uni o'z ichiga olgan hafta
  // boshini. Oldin bu yer "4-yanvar 1-haftada" qoidasini
  // alohida qo'llardi va `weekStartsOn: 'SUN'` da ikkalasi bir
  // haftaga farq qilib, **har bir** haftalik kalit rad etilardi.
  const jan4 = `${match[1]}-01-04`;
  const firstIsoThursday = shiftDayKey(jan4, 3 - mondayOffset(jan4));
  const thursday = shiftDayKey(firstIsoThursday, (week - 1) * 7);
  return shiftDayKey(thursday, -weekOffset(thursday, weekStartsOn));
}

const MIN_YEAR = 2020;
const MAX_YEAR = 2100;

function isYear(raw: string): boolean {
  if (!/^\d{4}$/.test(raw)) return false;
  const year = Number(raw);
  return year >= MIN_YEAR && year <= MAX_YEAR;
}

function pad(value: number, length: number): string {
  return String(value).padStart(length, '0');
}

/** Oy nomlari (social.md §4.3) — shablon o'zgaruvchilari uchun. */
const MONTH_NAMES: Readonly<Record<string, readonly string[]>> = {
  uz: [
    'Yanvar',
    'Fevral',
    'Mart',
    'Aprel',
    'May',
    'Iyun',
    'Iyul',
    'Avgust',
    'Sentabr',
    'Oktabr',
    'Noyabr',
    'Dekabr',
  ],
  'uz-Cyrl': [
    'Январь',
    'Февраль',
    'Март',
    'Апрель',
    'Май',
    'Июнь',
    'Июль',
    'Август',
    'Сентябрь',
    'Октябрь',
    'Ноябрь',
    'Декабрь',
  ],
  ru: [
    'Январь',
    'Февраль',
    'Март',
    'Апрель',
    'Май',
    'Июнь',
    'Июль',
    'Август',
    'Сентябрь',
    'Октябрь',
    'Ноябрь',
    'Декабрь',
  ],
  en: [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ],
};

/**
 * Banner va sovrin sarlavhalaridagi `{year}`, `{month}`,
 * `{MONTH}`, `{week}` qiymatlari (social.md §4.3).
 *
 * `WEEK` da `{year}` — **ISO hafta yili**: 2026-W01 ba'zan
 * 2025-yil dekabrida boshlanadi.
 */
export function periodVars(range: PeriodRange, locale: string): Record<string, string> {
  const names = MONTH_NAMES[locale] ?? MONTH_NAMES.uz;
  const month = names[Number(range.startDay.slice(5, 7)) - 1] ?? '';
  const year = range.period === 'WEEK' ? range.periodKey.slice(0, 4) : range.startDay.slice(0, 4);

  return {
    year,
    month,
    MONTH: month.toUpperCase(),
    week: range.period === 'WEEK' ? String(Number(range.periodKey.slice(6))) : '',
  };
}
