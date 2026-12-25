import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from '@database/entities/base.entity';
import { PaymeOrderType } from './payme-order-type.enum';
import { PaymeTransactionState } from './payme-transaction-state.enum';

/**
 * bigint (ms) ustunlarini JS `number` ga aylantiruvchi transformer. Payme
 * vaqtlari 13 xonali (< 2^53) — xavfsiz butun son oralig'ida.
 */
const msBigintTransformer = {
  to: (value: number): number => value,
  from: (value: string | null): number => (value === null ? 0 : Number(value)),
};

/**
 * Payme tranzaksiyasi — Payme Merchant API lifecycle'ining yagona manbai.
 * Bizning `Purchase`/`UserSubscription` (PENDING) buyurtmasiga
 * `orderType` + `orderId` orqali bog'lanadi.
 */
@Entity('payme_transactions')
@Index(['orderType', 'orderId'])
// Tiklash (`POST /subscriptions/restore`) foydalanuvchining bajarilgan
// tranzaksiyalarini shu bo'yicha o'qiydi.
@Index(['userId', 'state'])
export class PaymeTransaction extends BaseEntity {
  /** Payme tranzaksiya identifikatori (`params.id`). Takrorlanmas. */
  @Index({ unique: true })
  @Column({ type: 'varchar' })
  paymeId: string;

  /** Buyurtma turi (kitob xaridi yoki obuna). */
  @Column({ type: 'enum', enum: PaymeOrderType })
  orderType: PaymeOrderType;

  /** Buyurtma id'si — `Purchase.id` yoki `UserSubscription.id`. */
  @Column({ type: 'uuid' })
  orderId: string;

  /** Buyurtma egasi (audit/statement uchun). */
  @Column({ type: 'uuid' })
  userId: string;

  /** Payme yuborgan summa — tiyinda. */
  @Column({ type: 'int' })
  amount: number;

  /** Tranzaksiya holati (1/2/-1/-2). */
  @Column({ type: 'int', default: PaymeTransactionState.CREATED })
  state: PaymeTransactionState;

  /** Bekor qilish sababi (Payme reason kodi), yo'q bo'lsa null. */
  @Column({ type: 'int', nullable: true })
  reason: number | null;

  /** Payme yaratgan vaqt (ms). */
  @Column({ type: 'bigint', transformer: msBigintTransformer })
  createTime: number;

  /** Bajarilgan vaqt (ms), yo'q bo'lsa 0. */
  @Column({ type: 'bigint', default: 0, transformer: msBigintTransformer })
  performTime: number;

  /** Bekor qilingan vaqt (ms), yo'q bo'lsa 0. */
  @Column({ type: 'bigint', default: 0, transformer: msBigintTransformer })
  cancelTime: number;
}
