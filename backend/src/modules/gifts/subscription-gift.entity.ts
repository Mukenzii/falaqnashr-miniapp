import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from '@database/entities/base.entity';
import { GiftStatus } from './gift-status.enum';

/**
 * Sovg'a qilingan obuna (B13, taqdimot 3.1).
 *
 * Xaridor tarifni to'laydi, oluvchi esa kod (havola) bilan qabul
 * qiladi — o'shanda unga to'lovsiz obuna qatori yaratiladi
 * (`source: REWARD`). Tushum shu jadvalda: oluvchi qatorida `amount` 0.
 */
@Entity('subscription_gifts')
export class SubscriptionGift extends BaseEntity {
  @Index('IDX_subscription_gifts_buyer')
  @Column({ type: 'uuid', name: 'buyer_id' })
  buyerId: string;

  @Column({ type: 'uuid', name: 'plan_id' })
  planId: string;

  /** Narx snapshot'i (so'm) — Payme aynan shuncha yechadi. */
  @Column({ type: 'int' })
  amount: number;

  @Column({ type: 'varchar', length: 16, default: GiftStatus.PENDING })
  status: GiftStatus;

  /**
   * Qabul qilish kodi (`XXXX-XXXX-XXXX`, ~59 bit). Faqat xaridor va
   * oluvchiga ko'rinadi; to'lanmaguncha ishlamaydi.
   */
  @Index('UQ_subscription_gifts_code', { unique: true })
  @Column({ type: 'varchar', length: 16 })
  code: string;

  /**
   * Oluvchi telefoni (`+998...`). Berilsa — faqat shu raqamli akkaunt
   * qabul qiladi (havola begona qo'lga tushsa ham). `null` — havolasi
   * bor har kim.
   */
  @Index('IDX_subscription_gifts_recipient_phone')
  @Column({ type: 'varchar', length: 16, name: 'recipient_phone', nullable: true })
  recipientPhone: string | null;

  /** Xaridorning tabrigi (ixtiyoriy). */
  @Column({ type: 'varchar', length: 200, nullable: true })
  message: string | null;

  @Column({ type: 'varchar', name: 'txn_id', nullable: true })
  txnId: string | null;

  @Column({ type: 'timestamptz', name: 'paid_at', nullable: true })
  paidAt: Date | null;

  /** Qabul qilish muddati (to'lovdan keyin `GIFT_REDEEM_DAYS`). */
  @Column({ type: 'timestamptz', name: 'redeem_by', nullable: true })
  redeemBy: Date | null;

  @Column({ type: 'uuid', name: 'redeemed_by_id', nullable: true })
  redeemedById: string | null;

  @Column({ type: 'timestamptz', name: 'redeemed_at', nullable: true })
  redeemedAt: Date | null;

  /** Oluvchiga yaratilgan obuna qatori — qaytarishda bekor qilinadi. */
  @Column({ type: 'uuid', name: 'redeemed_subscription_id', nullable: true })
  redeemedSubscriptionId: string | null;
}
