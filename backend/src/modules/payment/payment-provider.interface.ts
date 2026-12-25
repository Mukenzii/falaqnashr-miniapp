/** To'lov so'rovi. */
export interface ChargeRequest {
  userId: string;
  /** Summa, UZS (butun som). */
  amount: number;
  /** Inson o'qiy oladigan izoh (audit/log uchun). */
  description: string;
}

/** To'lov natijasi. */
export interface ChargeResult {
  success: boolean;
  /** Provayder tranzaksiya identifikatori (Octobank txn id). */
  txnId: string;
}

/**
 * To'lov provayderi abstraksiyasi. Hozir `MockPaymentProvider` (har doim
 * muvaffaqiyat) ishlatiladi; productionда Octobank implementatsiyasi shu
 * interfeysni qondiradi — qolgan kod (purchase/subscription) o'zgarmaydi.
 */
export interface PaymentProvider {
  charge(req: ChargeRequest): Promise<ChargeResult>;
}

/** DI token. */
export const PAYMENT_PROVIDER = Symbol('PAYMENT_PROVIDER');
