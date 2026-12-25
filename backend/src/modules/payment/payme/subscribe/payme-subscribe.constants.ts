/**
 * Payme **Subscribe API** konstantalari (Merchant API'dan alohida protokol).
 *
 * Merchant API — Payme serveri bizni chaqiradi (webhook). Subscribe API esa
 * teskari: **biz** Payme'ga chiqamiz (`POST {apiUrl}`, JSON-RPC 2.0).
 *
 * Rasmiy hujjat: developer.help.paycom.uz → "Metody Subscribe API".
 */

/** Subscribe API JSON-RPC metod nomlari. */
export const PaymeSubscribeMethod = {
  /** Karta tokenini tekshirish (server tomoni, kalit talab qiladi). */
  CARDS_CHECK: 'cards.check',
  /** Karta tokenini o'chirish (server tomoni). */
  CARDS_REMOVE: 'cards.remove',
  /** Chek yaratish. */
  RECEIPTS_CREATE: 'receipts.create',
  /** Chekni saqlangan karta tokeni bilan to'lash. */
  RECEIPTS_PAY: 'receipts.pay',
  /** Chek holatini olish (faqat `state`). */
  RECEIPTS_CHECK: 'receipts.check',
  /** Chekni bekor qilish. */
  RECEIPTS_CANCEL: 'receipts.cancel',
} as const;

/**
 * Chek holatlari (hujjat: "Sostoyaniya cheka").
 *
 * `CREATED`..`CLOSING` — oraliq holatlar, ya'ni to'lov hali yurib turibdi va
 * natijani **so'rab olish** kerak. `PAID` — yakuniy muvaffaqiyat.
 * `CANCELLED` — yakuniy muvaffaqiyatsizlik.
 */
export const PaymeReceiptState = {
  /** Chek yaratildi, to'lov tasdig'i kutilmoqda. */
  CREATED: 0,
  /** Birinchi tekshiruv bosqichi. */
  CHECKING: 1,
  /** Kartadan pul yechilmoqda. */
  DEBITING: 2,
  /** Tranzaksiya yopilmoqda. */
  CLOSING: 3,
  /** Chek to'landi. */
  PAID: 4,
  /** Mablag' ushlab turilgan (hold). */
  HELD: 5,
  /** Ushlash buyrug'i qabul qilindi. */
  HOLD_PENDING: 6,
  /** Qo'lda aralashuv uchun pauzada. */
  PAUSED: 20,
  /** Bekor qilish navbatida. */
  CANCEL_QUEUED: 21,
  /** Tranzaksiyani yopish navbatida. */
  CLOSE_QUEUED: 30,
  /** Chek bekor qilindi. */
  CANCELLED: 50,
} as const;

/** To'lov muvaffaqiyatli tugaganini bildiruvchi yagona holat. */
export function isReceiptPaid(state: number): boolean {
  return state === PaymeReceiptState.PAID;
}

/**
 * Holat yakunlanganmi — ya'ni boshqa o'zgarmaydimi.
 *
 * `PAID` va `CANCELLED` yakuniy. Qolganlari (0–3, 5, 6, 20, 21, 30) oraliq:
 * ularda to'lovni "muvaffaqiyatsiz" deb hisoblash **xato** bo'lardi —
 * pul yechilib, buyurtma faollashmasdan qolib ketardi.
 */
export function isReceiptFinal(state: number): boolean {
  return state === PaymeReceiptState.PAID || state === PaymeReceiptState.CANCELLED;
}

/** Chek `detail.receipt_type` — 0: sotish/qaytarish (fiskalizatsiya). */
export const RECEIPT_TYPE_SALE = 0;

/** Tashqi so'rov timeouti (ms). Payme sekin javob bersa so'rov osilib qolmasin. */
export const SUBSCRIBE_TIMEOUT_MS = 20_000;
