/**
 * So'rovnoma qoidalari (B12) — servis va hisobot uchun yagona manba.
 */

/** Eng yosh va eng keksa javob: bolalar kitoblari uchun 5 yosh, yuqorisi 100. */
export const SURVEY_MIN_AGE = 5;
export const SURVEY_MAX_AGE = 100;

/**
 * Toshkent bo'yicha joriy yil. Server UTC'da ishlaydi: 31-dekabr
 * kechasi 19:00 dan keyin Toshkentda yangi yil boshlangan bo'ladi.
 */
export function currentYearTashkent(now: Date = new Date()): number {
  return new Date(now.getTime() + 5 * 60 * 60 * 1000).getUTCFullYear();
}

/** Tug'ilgan yil oqilona oraliqdami. */
export function isPlausibleBirthYear(year: number, now: Date = new Date()): boolean {
  const current = currentYearTashkent(now);
  return (
    Number.isInteger(year) && year >= current - SURVEY_MAX_AGE && year <= current - SURVEY_MIN_AGE
  );
}

/**
 * Hisobotdagi yosh guruhlari. Yosh `joriy yil − tug'ilgan yil`
 * (taxminiy, ±1): faqat yil so'raladi — to'liq sana shaxsiy
 * ma'lumotni keraksiz oshirardi.
 */
export const AGE_GROUPS = [
  { key: 'under18', max: 17 },
  { key: '18-24', max: 24 },
  { key: '25-34', max: 34 },
  { key: '35-44', max: 44 },
  { key: '45-54', max: 54 },
  { key: '55plus', max: Number.POSITIVE_INFINITY },
] as const;

export type AgeGroupKey = (typeof AGE_GROUPS)[number]['key'] | 'unknown';

export function ageGroupOf(birthYear: number | null, currentYear: number): AgeGroupKey {
  if (birthYear === null) return 'unknown';
  const age = currentYear - birthYear;
  return AGE_GROUPS.find((group) => age <= group.max)?.key ?? 'unknown';
}
