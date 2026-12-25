import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseEntity } from '@database/entities/base.entity';
import { PaymeOrderType } from '../payme-order-type.enum';
import { PaymeCard } from './payme-card.entity';

/** bigint (ms) ↔ JS `number`. Payme vaqtlari 13 xonali, xavfsiz oraliqda. */
const msBigint = {
  to: (value: number): number => value,
  from: (value: string | null): number => (value === null ? 0 : Number(value)),
};

/**
 * Subscribe API cheki — saqlangan karta bilan qilingan to'lovning yagona
 * yozuvi.
 *
 * Nega `payme_transactions` dan alohida jadval: ikki protokolning holat
 * raqamlari **boshqacha**. Merchant API da `state` 1/2/−1/−2, Subscribe
 * API da chek holati 0…50 va ma'nolari butunlay boshqa. Bitta ustunda
 * ikkisini saqlash "holat 2" ni ikki xil o'qishga olib kelardi.
 *
 * Bu jadval `receipts.pay` javobi yo'qolib ketgan holatni tiklash uchun
 * ham kerak: chek id'si bizda qolsa, `receipts.check` bilan natijani
 * qayta so'rab, buyurtmani faollashtirish mumkin.
 */
@Entity('payme_receipts')
// Bekor qilingan cheklarni ham qidirish (tarix, diagnostika) —
// pastdagi partial unique indeks ularni qamramaydi.
@Index('IDX_payme_receipts_order', ['orderType', 'orderId'])
// Tiklash: foydalanuvchining tugallanmagan cheklari.
@Index('IDX_payme_receipts_user', ['userId'])
/**
 * Bir buyurtmada bir vaqtda faqat **bitta tirik** chek.
 *
 * Bu butunlik cheklovi, nafaqat tezlik: ikki parallel so'rov (ilova
 * tugmani ikki marta bossa) ikki chek yaratib, kartadan **ikki marta**
 * pul yechardi — "o'qib, keyin yozish" tekshiruvi buni ushlamaydi.
 * Shuning uchun metadata'da ham e'lon qilinadi: `DB_SYNCHRONIZE=true`
 * metadata'da yo'q indeksni tushirib yuboradi.
 *
 * `50` — `PaymeReceiptState.CANCELLED`; SQL shartida TS enum'ini
 * ishlatib bo'lmaydi.
 */
@Index('UQ_payme_receipts_live_order', ['orderType', 'orderId'], {
  unique: true,
  where: '"state" <> 50 AND deleted_at IS NULL',
})
export class PaymeReceipt extends BaseEntity {
  /**
   * Payme chek identifikatori (`receipt._id`). Takrorlanmas — bir chek
   * ikki marta yozilmaydi, ya'ni ikki marta faollashtirish ham yo'q.
   */
  @Index('UQ_payme_receipts_receipt', { unique: true })
  @Column({ type: 'varchar', length: 64 })
  receiptId: string;

  @Column({ type: 'enum', enum: PaymeOrderType })
  orderType: PaymeOrderType;

  /** Buyurtma id'si — `Purchase.id` yoki `UserSubscription.id`. */
  @Column({ type: 'uuid' })
  orderId: string;

  @Column({ type: 'uuid' })
  userId: string;

  /**
   * To'lov qilingan karta. Karta o'chirilsa `null` bo'ladi — to'lov
   * yozuvi esa qoladi (moliyaviy tarix kartadan uzun yashaydi).
   */
  @ManyToOne(() => PaymeCard, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'cardId', foreignKeyConstraintName: 'FK_payme_receipts_card' })
  card: PaymeCard | null;

  @Column({ type: 'uuid', nullable: true })
  cardId: string | null;

  /** Summa — **tiyinda** (Payme boshqa birlikni bilmaydi). */
  @Column({ type: 'int' })
  amount: number;

  /** Chek holati (`PaymeReceiptState`): 0 yaratildi … 4 to'landi … 50 bekor. */
  @Column({ type: 'int' })
  state: number;

  /** To'langan vaqt (ms), yo'q bo'lsa 0. */
  @Column({ type: 'bigint', default: 0, transformer: msBigint })
  payTime: number;

  /** Bekor qilingan vaqt (ms), yo'q bo'lsa 0. */
  @Column({ type: 'bigint', default: 0, transformer: msBigint })
  cancelTime: number;

  /**
   * Buyurtma shu chek bo'yicha faollashtirilganmi.
   *
   * `state = 4` ning o'zi yetmaydi: pul yechilib, faollashtirish
   * yiqilgan bo'lishi mumkin (baza uzilishi). Tiklash aynan shu
   * bayroqqa qarab ishlaydi.
   */
  @Column({ type: 'boolean', default: false })
  isFulfilled: boolean;

  /**
   * Foydalanuvchi to'lov bilan birga **avtomatik yangilashni ham**
   * so'raganmi (`POST /payments/payme/pay { autoRenew: true }`,
   * mobil taklifi 2026-11-07 §2a).
   *
   * **Nega chekda saqlanadi, so'rov ichida ushlanmaydi.** Chek
   * `CREATED` holatida qolib ketishi mumkin (javob yo'qoldi,
   * foydalanuvchi ekrandan chiqdi) va buyurtmani keyinroq **fon
   * ishi** faollashtiradi. Niyat so'rov doirasida qolsa, aynan shu
   * holatda bayroq qo'yilmasdan qolardi — ya'ni ilova ikki qadamga
   * ajratganda yuzaga kelgan muammoning o'zi takrorlanardi.
   *
   * Faqat `orderType = subscription` da ma'noli; kitob xaridida
   * so'rov validatsiyada rad etiladi.
   */
  @Column({ type: 'boolean', default: false })
  autoRenewRequested: boolean;

  /**
   * Payme xatosi (bo'lsa) — diagnostika uchun qisqa matn. Karta tokeni
   * yoki raqami bu yerga **tushmaydi**.
   */
  @Column({ type: 'varchar', length: 300, nullable: true })
  failure: string | null;
}
