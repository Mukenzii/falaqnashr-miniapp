/**
 * Bayroqli sessiya ustidagi operator ishi (`moderation.md` §3).
 *
 * `OPEN` — bayroq paydo bo'lganda avtomatik qo'yiladi;
 * `DISMISSED` — "normal", yong'oqlar tegilmaydi;
 * `CONFIRMED` — yong'oq qaytarib olindi.
 */
export enum SessionReviewStatus {
  OPEN = 'OPEN',
  DISMISSED = 'DISMISSED',
  CONFIRMED = 'CONFIRMED',
}
