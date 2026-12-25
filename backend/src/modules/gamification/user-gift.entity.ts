import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseEntity } from '@database/entities/base.entity';
import { User } from '@modules/users/entities/user.entity';
import { RewardSource } from './user-reward.entity';

/**
 * Yopiq sovg'a qutisi (BACKEND_API.md §3.11, Q9).
 *
 * Tarkibi **ochish paytida** aniqlanadi va `openedRewardCode` ga
 * yoziladi: qayta ochishda natija o'zgarmaydi. Oldindan
 * aniqlansa, quti javobi orqali tarkibni bilib, ochishdan oldin
 * "yaxshisini kutish" mumkin bo'lardi.
 */
@Entity('user_gifts')
@Index('idx_user_gifts_user_opened', ['userId', 'openedAt'])
export class UserGift extends BaseEntity {
  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user?: User;

  @Column({ type: 'uuid', name: 'user_id' })
  userId: string;

  /** `settings.giftBoxes` dagi quti kodi. */
  @Column({ type: 'varchar', length: 64, name: 'box_code' })
  boxCode: string;

  @Column({ type: 'varchar', length: 16, default: RewardSource.STREAK })
  source: RewardSource;

  /** Bitta quti bir marta beriladi: `STREAK:{user}:{kun}:{tsikl}`. */
  @Index('uq_user_gifts_key', { unique: true, where: 'deleted_at IS NULL' })
  @Column({ type: 'varchar', length: 200, name: 'idempotency_key' })
  idempotencyKey: string;

  @Column({ type: 'timestamptz', name: 'opened_at', nullable: true })
  openedAt: Date | null;

  /** Ochilganda aniqlangan sovg'a kodi. */
  @Column({ type: 'varchar', length: 64, name: 'opened_reward_code', nullable: true })
  openedRewardCode: string | null;
}
