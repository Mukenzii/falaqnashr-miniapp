import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseEntity } from '@database/entities/base.entity';
import { PromoCode } from './promo-code.entity';
import { PromoRedemptionKind, PromoRedemptionStatus } from './promo-code.enum';

/**
 * Promokoddan foydalanish (`commerce-notifications-support.md` §7.4).
 *
 * Qator buyurtma yaratilganda `PENDING` holatida paydo bo'ladi
 * (`order_id` — buyurtma qatori) va to'lov natijasiga qarab `PAID`,
 * `FAILED` yoki `REFUNDED` ga o'tadi. `maxPerUser` va
 * `maxRedemptions` tekshiruvlari aynan shu yozuvlar bo'yicha
 * hisoblanadi: `PENDING` ham o'rinni egallaydi, aks holda bir vaqtda
 * ochilgan buyurtmalar limitdan oshib ketardi.
 */
@Entity('promo_redemptions')
// Kod bo'yicha tarix: eng yangisi birinchi (§7.4).
@Index('IDX_promo_redemptions_promo', ['promoCodeId', 'createdAt'])
// `maxPerUser` tekshiruvi.
@Index('IDX_promo_redemptions_user', ['promoCodeId', 'userId'])
export class PromoRedemption extends BaseEntity {
  @Column({ type: 'uuid', name: 'promo_code_id' })
  promoCodeId: string;

  @ManyToOne(() => PromoCode, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'promo_code_id' })
  promoCode?: PromoCode;

  @Column({ type: 'uuid', name: 'user_id' })
  userId: string;

  @Column({ type: 'varchar', length: 16 })
  kind: PromoRedemptionKind;

  /** Obuna tarifi yoki kitob id'si — FK emas, snapshot bilan birga. */
  @Column({ type: 'uuid', name: 'target_id', nullable: true })
  targetId: string | null;

  /**
   * **Buyurtma** id'si: `user_subscriptions.id` yoki `purchases.id`.
   *
   * `targetId` dan farq qiladi va ikkalasi ham kerak: `targetId`
   * "nimaga chegirma berildi" (tarif yoki kitob — adminka shu nomni
   * ko'rsatadi), `orderId` esa "qaysi to'lov" — to'lov o'tganda yoki
   * qaytarilganda aynan shu qator topiladi.
   *
   * FK emas: buyurtma o'chsa ham foydalanish tarixi qolsin.
   * Partial unique: bitta buyurtmaga ikki chegirma bo'lmaydi.
   */
  @Index('UQ_promo_redemptions_order', { unique: true, where: 'order_id IS NOT NULL' })
  @Column({ type: 'uuid', name: 'order_id', nullable: true })
  orderId: string | null;

  /**
   * Chegirmadan **oldingi** narx. Tarif narxi keyin o'zgarsa ham
   * tarix o'zgarmasin.
   */
  @Column({ type: 'int', name: 'order_amount' })
  orderAmount: number;

  @Column({ type: 'int', name: 'discount_amount' })
  discountAmount: number;

  @Column({ type: 'int', name: 'final_amount' })
  finalAmount: number;

  @Column({ type: 'varchar', length: 16, default: PromoRedemptionStatus.PENDING })
  status: PromoRedemptionStatus;

  /** To'lov tarixidagi raqam (`FN-…`) — mavjud bo'lsa. */
  @Column({ type: 'varchar', length: 64, name: 'payment_id', nullable: true })
  paymentId: string | null;
}
