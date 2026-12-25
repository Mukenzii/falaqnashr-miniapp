/**
 * Payme tranzaksiyasining holati (Payme protokoli qiymatlari).
 * - CREATED (1)                    — yaratildi, to'lov kutilmoqda
 * - COMPLETED (2)                  — bajarildi (to'landi)
 * - CANCELLED (-1)                 — bajarilmasdan bekor qilindi
 * - CANCELLED_AFTER_COMPLETE (-2)  — bajarilgandan keyin bekor (qaytarish)
 */
export enum PaymeTransactionState {
  CREATED = 1,
  COMPLETED = 2,
  CANCELLED = -1,
  CANCELLED_AFTER_COMPLETE = -2,
}
