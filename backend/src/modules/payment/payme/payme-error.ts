/**
 * Payme Merchant API xato modeli. Payme protokoli xato javobini
 * `{ code, message: { ru, uz, en }, data? }` ko'rinishida talab qiladi —
 * shuning uchun xabar bu yerda uch tilda hardcode qilinadi (nestjs-i18n emas).
 */

/** Uch tilli xato xabari (Payme formati). */
export interface PaymeLocalizedMessage {
  ru: string;
  uz: string;
  en: string;
}

/** Payme JSON-RPC xato kodlari. */
export const PaymeErrorCode = {
  // Transport / RPC (Payme standarti)
  PARSE_ERROR: -32700,
  INVALID_REQUEST: -32600,
  METHOD_NOT_FOUND: -32601,
  SYSTEM_ERROR: -32400,
  INSUFFICIENT_PRIVILEGE: -32504,

  // Biznes (Payme standarti)
  INVALID_AMOUNT: -31001,
  TRANSACTION_NOT_FOUND: -31003,
  CANNOT_CANCEL: -31007,
  CANNOT_PERFORM: -31008,

  // Account/buyurtma xatolari (-31050..-31099 oralig'i). `data` — muammoli
  // account maydoni nomi (`order_id` yoki `type`).
  ORDER_NOT_FOUND: -31050,
  ORDER_NOT_PAYABLE: -31051,
  ORDER_ALREADY_PAID: -31052,
  ORDER_HAS_ACTIVE_TX: -31053,
} as const;

export type PaymeErrorCodeValue = (typeof PaymeErrorCode)[keyof typeof PaymeErrorCode];

/** Payme JSON-RPC xatosi. Controller uni `{code, message, data}` ga aylantiradi. */
export class PaymeError extends Error {
  constructor(
    readonly code: PaymeErrorCodeValue,
    readonly localizedMessage: PaymeLocalizedMessage,
    readonly data?: string,
  ) {
    super(localizedMessage.en);
    this.name = 'PaymeError';
  }

  /** JSON-RPC `error` obyektiga aylantiradi. */
  toRpcError(): { code: number; message: PaymeLocalizedMessage; data?: string } {
    return {
      code: this.code,
      message: this.localizedMessage,
      ...(this.data !== undefined ? { data: this.data } : {}),
    };
  }
}

/** Tayyor xatolarni yaratuvchi yordamchilar. */
export const PaymeErrors = {
  auth: (): PaymeError =>
    new PaymeError(PaymeErrorCode.INSUFFICIENT_PRIVILEGE, {
      ru: 'Недостаточно привилегий для выполнения операции',
      uz: 'Amalni bajarish uchun huquq yetarli emas',
      en: 'Insufficient privileges',
    }),

  methodNotFound: (): PaymeError =>
    new PaymeError(PaymeErrorCode.METHOD_NOT_FOUND, {
      ru: 'Запрошенный метод не найден',
      uz: "So'ralgan metod topilmadi",
      en: 'Method not found',
    }),

  systemError: (): PaymeError =>
    new PaymeError(PaymeErrorCode.SYSTEM_ERROR, {
      ru: 'Внутренняя ошибка сервера',
      uz: 'Serverning ichki xatosi',
      en: 'Internal server error',
    }),

  invalidAmount: (): PaymeError =>
    new PaymeError(PaymeErrorCode.INVALID_AMOUNT, {
      ru: 'Неверная сумма',
      uz: "Noto'g'ri summa",
      en: 'Invalid amount',
    }),

  transactionNotFound: (): PaymeError =>
    new PaymeError(PaymeErrorCode.TRANSACTION_NOT_FOUND, {
      ru: 'Транзакция не найдена',
      uz: 'Tranzaksiya topilmadi',
      en: 'Transaction not found',
    }),

  cannotPerform: (): PaymeError =>
    new PaymeError(PaymeErrorCode.CANNOT_PERFORM, {
      ru: 'Невозможно выполнить операцию',
      uz: "Amalni bajarib bo'lmadi",
      en: 'Unable to perform operation',
    }),

  cannotCancel: (): PaymeError =>
    new PaymeError(PaymeErrorCode.CANNOT_CANCEL, {
      ru: 'Невозможно отменить транзакцию',
      uz: "Tranzaksiyani bekor qilib bo'lmadi",
      en: 'Unable to cancel transaction',
    }),

  orderNotFound: (field = 'order_id'): PaymeError =>
    new PaymeError(
      PaymeErrorCode.ORDER_NOT_FOUND,
      {
        ru: 'Заказ не найден',
        uz: 'Buyurtma topilmadi',
        en: 'Order not found',
      },
      field,
    ),

  orderNotPayable: (): PaymeError =>
    new PaymeError(
      PaymeErrorCode.ORDER_NOT_PAYABLE,
      {
        ru: 'Заказ недоступен для оплаты',
        uz: "Buyurtma to'lov uchun mavjud emas",
        en: 'Order is not payable',
      },
      'order_id',
    ),

  orderAlreadyPaid: (): PaymeError =>
    new PaymeError(
      PaymeErrorCode.ORDER_ALREADY_PAID,
      {
        ru: 'Заказ уже оплачен',
        uz: "Buyurtma allaqachon to'langan",
        en: 'Order is already paid',
      },
      'order_id',
    ),

  orderHasActiveTransaction: (): PaymeError =>
    new PaymeError(
      PaymeErrorCode.ORDER_HAS_ACTIVE_TX,
      {
        ru: 'По заказу уже есть незавершённая транзакция',
        uz: 'Buyurtmada tugallanmagan tranzaksiya mavjud',
        en: 'Order already has an unfinished transaction',
      },
      'order_id',
    ),
};
