import { randomUUID } from 'node:crypto';
import { EntityManager } from 'typeorm';
import { PaymeOrderType } from './payme-order-type.enum';
import { PaymeTransaction } from './payme-transaction.entity';
import { PaymeTransactionState } from './payme-transaction-state.enum';

/** Payme summalari tiyinda. */
const TIYIN_PER_SOM = 100;

/**
 * Mock tranzaksiya id'sining prefiksi.
 *
 * Haqiqiy Payme id si hech qachon bunday bo'lmaydi, shuning uchun
 * webhook bu qatorni `paymeId` bo'yicha topa olmaydi. Hisob-kitob
 * (`GetStatement`) esa **oraliq bo'yicha** o'qiydi, ya'ni u
 * shu prefiksni alohida chiqarib tashlashi kerak.
 */
export const MOCK_PAYME_ID_PREFIX = 'mock-';

/**
 * Mock tasdiqlash uchun "bajarilgan" to'lov yozuvi
 * (mobil feedback #3.6).
 *
 * Nega kerak: to'lov tarixi (`GET /payments/me`) va chek
 * (`GET /payments/:id`) **`payme_transactions`** jadvalidan
 * quriladi. Mock tasdiqlash obunani faollashtirar, lekin hech
 * qanday tranzaksiya yozmas edi — natijada stagingda xaridlar
 * tarixi bo'sh qolar va ilovaning o'sha ekranlarini sinab
 * bo'lmasdi (Payme stagingda yo'q).
 *
 * `paymeId` **`mock-` prefiksi bilan**: haqiqiy Payme id si
 * hech qachon bunday bo'lmaydi, ya'ni webhook bu qatorni
 * o'ziniki deb topa olmaydi va chalkashlik bo'lmaydi.
 *
 * Faqat mock yo'lidan chaqiriladi — u `NonProductionGuard` bilan
 * himoyalangan va productionda `404`.
 *
 * Yaratilgan `paymeId` **qaytariladi**: buyurtma qatoridagi `txnId`
 * shunga tenglashtiriladi, aks holda chekdagi "Amal muddati"
 * bo'limi bo'sh chiqadi — `PaymentsService.toListItem` sanalarni
 * `sub.txnId === txn.paymeId` shartida ko'rsatadi.
 */
export async function recordMockPayment(
  manager: EntityManager,
  input: {
    orderType: PaymeOrderType;
    orderId: string;
    userId: string;
    /** Buyurtma summasi — **so'mda** (tiyinga shu yerda o'giriladi). */
    amountSom: number;
  },
): Promise<string> {
  const now = Date.now();
  const paymeId = `${MOCK_PAYME_ID_PREFIX}${randomUUID()}`;
  await manager.save(
    manager.create(PaymeTransaction, {
      paymeId,
      orderType: input.orderType,
      orderId: input.orderId,
      userId: input.userId,
      amount: input.amountSom * TIYIN_PER_SOM,
      state: PaymeTransactionState.COMPLETED,
      createTime: now,
      performTime: now,
    }),
  );
  return paymeId;
}
