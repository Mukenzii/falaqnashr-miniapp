/** Payme Merchant API konstantalari. */

/** 1 so'm = 100 tiyin. Payme summalari doim tiyinda. */
export const TIYIN_PER_SOM = 100;

/**
 * Yaratilgan (CREATED) tranzaksiyaning maksimal umri — 12 soat (ms). Bundan
 * oshsa va bajarilmagan bo'lsa, PerformTransaction uni bekor qiladi (reason 4).
 */
export const TRANSACTION_TIMEOUT_MS = 43_200_000;

/** JSON-RPC bekor qilish sabablari (Payme protokoli). */
export const PaymeCancelReason = {
  /** Tranzaksiya muddati o'tdi (timeout). */
  TIMEOUT: 4,
} as const;

/** Payme Merchant API JSON-RPC metod nomlari. */
export const PaymeMethod = {
  CHECK_PERFORM: 'CheckPerformTransaction',
  CREATE: 'CreateTransaction',
  PERFORM: 'PerformTransaction',
  CANCEL: 'CancelTransaction',
  CHECK: 'CheckTransaction',
  GET_STATEMENT: 'GetStatement',
} as const;

/** Payme Basic auth login qismi (doimiy). */
export const PAYME_AUTH_LOGIN = 'Paycom';
