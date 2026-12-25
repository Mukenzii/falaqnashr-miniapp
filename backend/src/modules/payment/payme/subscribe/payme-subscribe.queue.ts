/** Payme Subscribe API fon ishlari. */

/** BullMQ navbat nomi. */
export const PAYME_QUEUE = 'payme';

/**
 * Chek holatini so'rab olish ishi.
 *
 * Nega kerak: `receipts.pay` javobi **yo'qolishi** mumkin (timeout,
 * deploy paytidagi qayta ishga tushish) yoki chek oraliq holatda
 * (1/2/3) qolishi mumkin. Pul yechilib, buyurtma `PENDING` da qolib
 * ketmasligi uchun chek holati qayta so'raladi.
 *
 * **Diqqat:** BullMQ `jobId` ichida `:` bo'lishi mumkin emas — shuning
 * uchun ajratgich `-`.
 */
export const RECEIPT_POLL_JOB = 'receipt-poll';

export interface ReceiptPollJobData {
  /** Payme chek id'si (`receipt._id`). */
  receiptId: string;
}

/** Bitta chek uchun takrorlanmas ish id'si. */
export function receiptPollJobId(receiptId: string): string {
  return `${RECEIPT_POLL_JOB}-${receiptId}`;
}

/**
 * Qayta urinishlar: 5s, 10s, 20s, 40s, 80s, 160s, 320s — ya'ni ~10
 * daqiqa. Payme cheki oraliq holatda bundan uzoq turmaydi; tursa,
 * "Obunani tiklash" tugmasi va kunlik tiklash yo'li qoladi.
 */
export const RECEIPT_POLL_ATTEMPTS = 7;
export const RECEIPT_POLL_BACKOFF_MS = 5_000;

/**
 * Avtomatik yangilashning kunlik skaneri (repeatable).
 *
 * Soat 10:00 (Toshkent) — ish vaqti: to'lov yiqilsa foydalanuvchi
 * o'sha kuni xabarni ko'rib, kartani to'ldirishga ulguradi.
 */
export const RENEWAL_SCAN_JOB = 'renewal-scan';

/**
 * Soat 10:00 — vaqt zonasi **aniq** beriladi (`RENEWAL_SCAN_TZ`), aks
 * holda BullMQ jarayonning lokal zonasini olardi va serverda `TZ`
 * o'zgarsa ish boshqa vaqtda yurardi. Loyihadagi boshqa kunlik
 * ishlarda ham shunday.
 */
export const RENEWAL_SCAN_CRON = '0 10 * * *';

/** Kun chegarasi ledger va hisob-kitoblar bilan bir xil zonada. */
export const RENEWAL_SCAN_TZ = 'Asia/Tashkent';
