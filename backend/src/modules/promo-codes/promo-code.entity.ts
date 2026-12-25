import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from '@database/entities/base.entity';
import { SubscriptionTier } from '@modules/subscriptions/subscription-tier.enum';
import { PromoAppliesTo, PromoSource, PromoType } from './promo-code.enum';

/**
 * Promokod (`commerce-notifications-support.md` §7).
 *
 * **Hisob yuritilmaydi:** `redemptionsCount` va `totalDiscountAmount`
 * ustun sifatida saqlanmaydi — ular `promo_redemptions` dan
 * hisoblanadi. Saqlanganda parallel ikki to'lov bir xil eski
 * qiymatni o'qib, bittasini yo'qotardi (kitob so'rovlaridagi
 * `requestCount` bilan aynan shu xato bo'lgan).
 */
@Entity('promo_codes')
// Adminka ro'yxati: eng yangisi birinchi.
@Index('IDX_promo_codes_created', ['createdAt'])
export class PromoCode extends BaseEntity {
  /**
   * Katta harfda saqlanadi, shuning uchun registrsiz unikal.
   * Partial: soft-delete qilingan kod qiymatini qayta ishlatish
   * mumkin (loyihadagi naqsh — `users.phone`, `books.slug`).
   */
  @Index('UQ_promo_codes_code', { unique: true, where: 'deleted_at IS NULL' })
  @Column({ type: 'varchar', length: 20 })
  code: string;

  @Column({ type: 'varchar', length: 16 })
  type: PromoType;

  /** PERCENT: 1–100; FIXED: so'm (butun). */
  @Column({ type: 'int' })
  value: number;

  @Column({ type: 'varchar', length: 16, name: 'applies_to' })
  appliesTo: PromoAppliesTo;

  /** Bo'sh — barcha tariflar. FK emas: tarif o'chsa kod yashab qoladi. */
  @Column({ type: 'jsonb', name: 'plan_ids', default: () => `'[]'` })
  planIds: string[];

  /** Bo'sh — barcha darajalar. `planIds` bilan birga — **AND**. */
  @Column({ type: 'jsonb', name: 'tier_codes', default: () => `'[]'` })
  tierCodes: SubscriptionTier[];

  @Column({ type: 'timestamptz', name: 'valid_from', nullable: true })
  validFrom: Date | null;

  @Column({ type: 'timestamptz', name: 'valid_until', nullable: true })
  validUntil: Date | null;

  /** `null` — cheksiz. */
  @Column({ type: 'int', name: 'max_redemptions', nullable: true })
  maxRedemptions: number | null;

  /** `null` — cheksiz. */
  @Column({ type: 'int', name: 'max_per_user', nullable: true })
  maxPerUser: number | null;

  /**
   * Yakuniy narxning pastki chegarasi (qaror, 2026-12-12): chegirma
   * qo'llangandan keyin mijoz shu summadan kam to'lamaydi. `null` —
   * chegara yo'q.
   *
   * Kerak, chunki promokod tarifning o'z chegirmasi **ustiga**
   * qo'shiladi: ro'yxatdan o'tgan kuni arzonlashgan yillik tarif
   * ustiga 50% lik kod tushsa, narx yarmidan ham pastga ketardi.
   */
  @Column({ type: 'int', name: 'min_final_amount', nullable: true })
  minFinalAmount: number | null;

  /** Faqat hali to'lov qilmagan foydalanuvchi. */
  @Column({ type: 'boolean', name: 'first_purchase_only', default: false })
  firstPurchaseOnly: boolean;

  /**
   * Shaxsiy kod egasi (sovg'a/sovrin). `null` — hamma ishlatadi.
   * FK emas: foydalanuvchi o'chsa kod tarixda qolsin.
   */
  @Index('IDX_promo_codes_owner', { where: 'owner_user_id IS NOT NULL' })
  @Column({ type: 'uuid', name: 'owner_user_id', nullable: true })
  ownerUserId: string | null;

  @Column({ type: 'varchar', length: 16, default: PromoSource.MANUAL })
  source: PromoSource;

  /** Ichki izoh — foydalanuvchiga ko'rinmaydi. */
  @Column({ type: 'varchar', length: 300, nullable: true })
  note: string | null;

  @Column({ type: 'boolean', name: 'is_active', default: true })
  isActive: boolean;
}
