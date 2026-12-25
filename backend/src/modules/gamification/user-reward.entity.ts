import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseEntity } from '@database/entities/base.entity';
import { User } from '@modules/users/entities/user.entity';
import { RewardType } from './reward-rules';

/**
 * Inventar elementining holati (BACKEND_API.md §3.11).
 *
 * `READY` — foydalanuvchi "Faollashtirish" bosishi kerak;
 * `CLAIMED` — avtomatik berilgan yoki allaqachon ishlatilgan;
 * `PENDING_FULFILLMENT` — jismoniy sovg'a, operator bog'lanadi;
 * `EXPIRED` — `activateBefore` o'tib ketdi.
 */
export enum RewardStatus {
  READY = 'READY',
  CLAIMED = 'CLAIMED',
  PENDING_FULFILLMENT = 'PENDING_FULFILLMENT',
  EXPIRED = 'EXPIRED',
}

/** Sovg'a qayerdan kelgani — ilovada "7 KUNLIK SERIYA" kabi sarlavha uchun. */
export enum RewardSource {
  ROAD = 'ROAD',
  STREAK = 'STREAK',
  GIFT_BOX = 'GIFT_BOX',
  LEVEL_UP = 'LEVEL_UP',
  ADMIN = 'ADMIN',
  /** Reyting sovrini (§3.15). */
  PRIZE = 'PRIZE',
}

/**
 * Muddati o'tgan `READY` element amalda `EXPIRED`.
 *
 * Sof funksiya: o'qish tomoni ham, keyinchalik faollashtirish
 * yo'li ham **bir xil** qoidaga tayanishi kerak — aks holda
 * ro'yxatda "muddati o'tgan" deb ko'rsatilgan sovg'ani
 * faollashtirib yuborish mumkin bo'lardi.
 */
export function effectiveRewardStatus(
  item: Pick<UserReward, 'status' | 'activateBefore'>,
  now: Date = new Date(),
): RewardStatus {
  if (
    item.status === RewardStatus.READY &&
    item.activateBefore !== null &&
    item.activateBefore.getTime() < now.getTime()
  ) {
    return RewardStatus.EXPIRED;
  }
  return item.status;
}

/**
 * Foydalanuvchiga berilgan sovg'a ("Mening sovg'alarim").
 *
 * `rewardCode` — `settings.rewards.catalog` dagi kod, FK emas:
 * admin ta'rifni arxivlasa ham berilgan sovg'a foydalanuvchida
 * qolishi kerak (gamification-catalog.md §1).
 *
 * `payload` — berilgan paytdagi ta'rif nusxasi (`title`, `params`).
 * Ta'rif keyin o'zgarsa, foydalanuvchi **o'zi olgan** narsani
 * ko'rishi kerak: 3 kunlik sinov keyinroq 7 kunlikka aylansa,
 * eski sovg'a 3 kunligicha qoladi.
 */
@Entity('user_rewards')
@Index('idx_user_rewards_user_status', ['userId', 'status'])
export class UserReward extends BaseEntity {
  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user?: User;

  @Column({ type: 'uuid', name: 'user_id' })
  userId: string;

  @Column({ type: 'varchar', length: 64, name: 'reward_code' })
  rewardCode: string;

  @Column({ type: 'varchar', length: 32 })
  type: RewardType;

  @Column({ type: 'varchar', length: 32, default: RewardStatus.READY })
  status: RewardStatus;

  @Column({ type: 'varchar', length: 16, default: RewardSource.ROAD })
  source: RewardSource;

  /**
   * Takrorlanmas kalit — bitta sovg'a bir marta beriladi.
   *
   * Yo'l qadami uchun `ROAD:{user}:{kod}`, seriya uchun
   * `STREAK:{user}:{kun}:{tsikl}`, qutidan chiqqani uchun
   * `BOX:{sovg'aId}`.
   */
  @Index('uq_user_rewards_key', { unique: true, where: 'deleted_at IS NULL' })
  @Column({ type: 'varchar', length: 200, name: 'idempotency_key' })
  idempotencyKey: string;

  /** `STREAK_FREEZE` kabi sanaladigan turlar uchun. */
  @Column({ type: 'int', nullable: true })
  count: number | null;

  /** `SUBSCRIPTION_TRIAL` — shu sanagacha faollashtirilishi kerak. */
  @Column({ type: 'timestamptz', name: 'activate_before', nullable: true })
  activateBefore: Date | null;

  @Column({ type: 'timestamptz', name: 'activated_at', nullable: true })
  activatedAt: Date | null;

  /** Berilgan paytdagi ta'rif nusxasi: `{ title, subtitle, params }`. */
  @Column({ type: 'jsonb', default: () => `'{}'` })
  payload: Record<string, unknown>;
}
