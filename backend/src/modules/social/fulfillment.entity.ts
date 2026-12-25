import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { LocalizedText } from '@common/localization';
import { User } from '@modules/users/entities/user.entity';
import { UserReward } from '@modules/gamification/user-reward.entity';

/** Navbatdagi element turi (social.md §9.1). */
export enum FulfillmentKind {
  PHYSICAL = 'PHYSICAL',
  /** Avtomatik berilmay qolgan raqamli sovg'a (§8.5 p.3). */
  DIGITAL = 'DIGITAL',
}

/** Qayerdan kelgani — operator ro'yxatidagi sarlavha uchun. */
export enum FulfillmentSource {
  PRIZE = 'PRIZE',
  ROAD = 'ROAD',
  STREAK = 'STREAK',
  GIFT_BOX = 'GIFT_BOX',
  LEVEL_UP = 'LEVEL_UP',
  ADMIN = 'ADMIN',
}

/**
 * Yetkazib berish holati (§9.2).
 *
 * `DELIVERED` va `CANCELLED` — **yakuniy**.
 */
export enum FulfillmentStatus {
  PENDING_CLAIM = 'PENDING_CLAIM',
  PENDING_FULFILLMENT = 'PENDING_FULFILLMENT',
  SHIPPED = 'SHIPPED',
  DELIVERED = 'DELIVERED',
  CANCELLED = 'CANCELLED',
  FAILED = 'FAILED',
}

/** Yetkazib berish manzili (§9.1). */
export interface ShippingInfo {
  fullName: string;
  phone: string;
  /** ISO 3166-2:UZ kodi (`UZ-SA`) — ro'yxat `regions` sozlamasida. */
  regionCode: string | null;
  /**
   * Kod tanlangan paytdagi nom — **snapshot**.
   *
   * Sozlamadagi nom keyin o'zgartirilsa (imlo tuzatish, qayta
   * nomlash) eski manzil o'zgarmasligi kerak: pochta yorlig'i
   * allaqachon chop etilgan bo'lishi mumkin.
   */
  regionName: string | null;
  district: string | null;
  address: string | null;
  comment: string | null;
}

/** Holat o'zgarishi tarixi. */
export interface FulfillmentEvent {
  status: FulfillmentStatus;
  at: string;
  /** Admin id'si; `null` — foydalanuvchi yoki tizim. */
  by: string | null;
  note: string | null;
}

/**
 * Operator navbati (social.md §9).
 *
 * **Alohida jadval**, `user_rewards` ustunlari emas: inventar
 * holati foydalanuvchiga ko'rinadigan narsa (`READY`,
 * `CLAIMED`, `PENDING_FULFILLMENT`), bu yerdagi holatlar esa
 * operator ishining bosqichlari (`SHIPPED`, `DELIVERED`,
 * `CANCELLED`). Ikkalasini bitta ustunga yig'ish ilovaga
 * tushunarsiz holatlar yuborishni anglatardi.
 *
 * Bog'lanish `user_rewards` ga: sovg'aning o'zi va uning
 * nomi o'sha yerda, bu yerda faqat yetkazib berish.
 */
@Entity('fulfillments')
// Qisman — migratsiyadagi bilan **aynan bir xil**: aks holda
// `DB_SYNCHRONIZE=true` muhitda TypeORM uni har ishga tushishda
// qayta yaratar va dev sxemasi proddan ajralib ketardi.
@Index('UQ_fulfillments_reward', ['rewardId'], {
  unique: true,
  where: 'reward_id IS NOT NULL',
})
@Index('IDX_fulfillments_status_created', ['status', 'createdAt'])
export class Fulfillment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** Inventardagi sovg'a; `null` — faqat raqamli xatolik yozuvi. */
  @Column({ type: 'uuid', name: 'reward_id', nullable: true })
  rewardId: string | null;

  @ManyToOne(() => UserReward, { nullable: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'reward_id' })
  reward?: UserReward | null;

  @Column({ type: 'uuid', name: 'user_id' })
  userId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user?: User;

  @Column({ type: 'varchar', length: 16 })
  kind: FulfillmentKind;

  @Column({ type: 'varchar', length: 16 })
  source: FulfillmentSource;

  /** Tayyor qisqa matn: `"Global · Oy · 2026-09 · 1-o'rin"`. */
  @Column({ type: 'varchar', length: 200, name: 'source_label' })
  sourceLabel: string;

  @Column({ type: 'jsonb', name: 'item_title' })
  itemTitle: LocalizedText;

  @Column({ type: 'int', default: 1 })
  quantity: number;

  @Column({ type: 'varchar', length: 32, name: 'reward_type' })
  rewardType: string;

  /** `false` — masalan "Muallif bilan uchrashuv": faqat kontakt. */
  @Column({ type: 'boolean', name: 'requires_address', default: true })
  requiresAddress: boolean;

  @Column({ type: 'varchar', length: 24, default: FulfillmentStatus.PENDING_FULFILLMENT })
  status: FulfillmentStatus;

  @Column({ type: 'jsonb', nullable: true })
  shipping: ShippingInfo | null;

  @Column({ type: 'varchar', length: 64, name: 'tracking_number', nullable: true })
  trackingNumber: string | null;

  @Column({ type: 'varchar', length: 120, nullable: true })
  carrier: string | null;

  /** Faqat adminlar ko'radi. */
  @Column({ type: 'text', name: 'operator_note', nullable: true })
  operatorNote: string | null;

  @Column({ type: 'text', name: 'failure_reason', nullable: true })
  failureReason: string | null;

  @Column({ type: 'timestamptz', name: 'claim_deadline', nullable: true })
  claimDeadline: Date | null;

  @Column({ type: 'jsonb', default: () => "'[]'" })
  history: FulfillmentEvent[];

  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz', name: 'updated_at' })
  updatedAt: Date;
}
