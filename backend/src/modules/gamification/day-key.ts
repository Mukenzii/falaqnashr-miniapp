/**
 * Gamifikatsiya "kuni" (BACKEND_API.md §3.4/1).
 *
 * `dayKey = date( toTashkent(occurredAt) − 03:00 )` — ya'ni kun
 * Toshkent vaqti bilan soat 03:00 da almashadi: 14-oktabr 02:30 dagi
 * o'qish 13-oktabrga yoziladi (kechasi o'qiyotgan odam seriyasini
 * yarim tunda yo'qotmasin).
 *
 * Amalda bu ikkita siljishning yig'indisi: `+05:00` (Toshkent) va
 * `−03:00` (kun chegarasi) = **+02:00**, shundan keyin UTC sanasi
 * olinadi. Loyihada sana-vaqt kutubxonasi yo'q, mintaqa esa qat'iy
 * (`transaction-number.ts` ham shunday qiladi).
 */

/** Toshkent mintaqasi siljishi (`+05:00`), millisekundda. */
const TASHKENT_OFFSET_MS = 5 * 60 * 60 * 1000;

/** Toshkent (+05:00) va 03:00 chegarasining yig'indisi, millisekundda. */
const DAY_KEY_SHIFT_MS = 2 * 60 * 60 * 1000;

/** `YYYY-MM-DD` ko'rinishidagi kun kaliti. */
export type DayKey = string;

export function toDayKey(instant: Date): DayKey {
  return new Date(instant.getTime() + DAY_KEY_SHIFT_MS).toISOString().slice(0, 10);
}

/**
 * Toshkent **devor soati**, `HH:mm`.
 *
 * `dayKey` dan farqli, bu yerda 03:00 chegarasi qo'llanmaydi:
 * foydalanuvchi eslatmani `21:00` ga qo'yganda u Toshkentda soat
 * 21:00 bo'lishini kutadi, "o'qish kuni"ning 21:00 ini emas
 * (`goal-reminder.service.ts`).
 */
export function toTashkentHhMm(instant: Date): string {
  return new Date(instant.getTime() + TASHKENT_OFFSET_MS).toISOString().slice(11, 16);
}

/**
 * Kun kalitining boshlanish momenti (UTC).
 *
 * Kalendar va hisobotlarda oraliq so'rovlari uchun kerak:
 * `[dayStart(key), dayStart(next(key)))`.
 */
export function dayKeyStart(key: DayKey): Date {
  return new Date(Date.parse(`${key}T00:00:00.000Z`) - DAY_KEY_SHIFT_MS);
}

/** Keyingi kun kaliti. */
export function nextDayKey(key: DayKey): DayKey {
  return toDayKey(new Date(dayKeyStart(key).getTime() + 24 * 60 * 60 * 1000 + DAY_KEY_SHIFT_MS));
}

/** Oldingi kun kaliti. */
export function previousDayKey(key: DayKey): DayKey {
  return toDayKey(new Date(dayKeyStart(key).getTime() - 24 * 60 * 60 * 1000 + DAY_KEY_SHIFT_MS));
}

/**
 * Kun kalitini `days` kun surdi (manfiy — orqaga).
 *
 * `nextDayKey`/`previousDayKey` ni halqada chaqirishdan afzal:
 * 90 kunni surish 90 ta `Date` yasashga aylanmaydi.
 */
export function shiftDayKey(key: DayKey, days: number): DayKey {
  return toDayKey(
    new Date(dayKeyStart(key).getTime() + days * 24 * 60 * 60 * 1000 + DAY_KEY_SHIFT_MS),
  );
}

/** Ikki kun kaliti orasidagi kunlar soni (`b − a`). */
export function dayKeyDiff(a: DayKey, b: DayKey): number {
  const ms = Date.parse(`${b}T00:00:00.000Z`) - Date.parse(`${a}T00:00:00.000Z`);
  return Math.round(ms / (24 * 60 * 60 * 1000));
}

/** Kun kaliti dushanbami — muzlatgich har dushanba beriladi (§3.4/4). */
export function isMonday(key: DayKey): boolean {
  return weekdayOf(key) === 'MON';
}

/** Hafta kunlari, `Date.getUTCDay()` tartibida (0 — yakshanba). */
const WEEKDAY_NAMES = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'] as const;

/** Kun kalitining hafta kuni (`streak.freezeGrantWeekday` bilan solishtirish uchun). */
export function weekdayOf(key: DayKey): (typeof WEEKDAY_NAMES)[number] {
  return WEEKDAY_NAMES[new Date(`${key}T00:00:00.000Z`).getUTCDay()];
}
