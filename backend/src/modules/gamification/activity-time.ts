import { TimeRange } from './accepted-seconds';
import { DayKey, dayKeyStart, nextDayKey, toDayKey } from './day-key';

/**
 * Sahifa o'tishlarini absolyut millisekundga keltiradi (§4.2).
 *
 * Ikki shakl qabul qilinadi: to'liq ISO vaqt (`2026-10-14T20:33:05+05:00`)
 * va `interval.from` dan boshlab millisekund siljish (`5000`). Faqat
 * `HH:mm:ss` ishlatilmaydi — 03:00 chegarasi va oflayn batch'da
 * noto'g'ri kunga tushardi.
 *
 * Oraliqdan tashqaridagi qiymat tashlanadi: aks holda bitta
 * heartbeat bilan butun kunni "jonli" qilib qo'yish mumkin bo'lardi.
 */
export function normalizePageTurns(
  raw: ReadonlyArray<string | number>,
  interval: TimeRange,
): number[] {
  const turns: number[] = [];

  for (const entry of raw) {
    const at = toInstant(entry, interval.from);
    if (at !== null && at >= interval.from && at <= interval.to) {
      turns.push(at);
    }
  }
  return turns;
}

function toInstant(entry: string | number, origin: number): number | null {
  if (typeof entry === 'number') {
    return Number.isFinite(entry) ? origin + entry : null;
  }
  if (typeof entry !== 'string') {
    return null;
  }

  const trimmed = entry.trim();
  // Sof raqamli satr ham siljish: JSON'da katta sonlar ba'zan
  // satr sifatida keladi.
  if (/^\d+$/.test(trimmed)) {
    return origin + Number(trimmed);
  }

  const parsed = new Date(trimmed).getTime();
  return Number.isNaN(parsed) ? null : parsed;
}

/**
 * Qabul qilingan oraliqlarni kun kaliti bo'yicha soniyalarga
 * bo'ladi.
 *
 * Kun chegarasi 03:00 (Toshkent, `day-key.ts`): yarim tundan keyin
 * o'qiyotgan odamning bitta heartbeat'i ikki kunga tegib ketishi
 * mumkin, va u vaqt o'sha kunlarga alohida yozilishi kerak —
 * seriya va kunlik maqsad shunga qarab hisoblanadi.
 */
export function splitByDay(ranges: ReadonlyArray<TimeRange>): Map<DayKey, number> {
  const perDay = new Map<DayKey, number>();

  for (const range of ranges) {
    let cursor = range.from;
    while (cursor < range.to) {
      const dayKey = toDayKey(new Date(cursor));
      const boundary = dayKeyStart(nextDayKey(dayKey)).getTime();
      const slice = Math.min(range.to, boundary) - cursor;
      perDay.set(dayKey, (perDay.get(dayKey) ?? 0) + slice);
      cursor += slice;
    }
  }

  // Soniyaga o'girish bo'lishdan **keyin**: har bo'lakni alohida
  // yaxlitlash bir necha soniyani yo'qotardi.
  return new Map([...perDay].map(([key, ms]) => [key, Math.floor(ms / 1000)]));
}
