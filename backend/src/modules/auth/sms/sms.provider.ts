/** SMS yetkazib beruvchi abstraksiyasi — implementatsiyalar almashtiriladi. */
export interface SmsProvider {
  send(phone: string, text: string): Promise<void>;
}

/** SmsProvider implementatsiyasini inject qilish uchun DI token. */
export const SMS_PROVIDER = Symbol('SMS_PROVIDER');

/**
 * Hisobdagi qoldiqni ayta oladigan provayder.
 *
 * `SmsProvider` dan ataylab alohida: yuborish har provayderda bor, qoldiqni
 * so'rash esa yo'q (masalan loglovchi fallback'da ma'nosi ham yo'q).
 */
export interface SmsBalanceProvider {
  /** Provayder hisobidagi qoldiq. */
  getBalance(): Promise<number>;
}

/** SmsBalanceProvider implementatsiyasini inject qilish uchun DI token. */
export const SMS_BALANCE_PROVIDER = Symbol('SMS_BALANCE_PROVIDER');
