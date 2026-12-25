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
import { LeaderboardPeriodRow } from './leaderboard-period.entity';
import { LeaderboardScope } from './leaderboard-settings';
import { PrizeKind, PrizeReward } from './prize-settings';
import { LeaderboardPeriod as PeriodName } from './period-key';

export enum AwardStatus {
  PENDING_CLAIM = 'PENDING_CLAIM',
  CLAIMED = 'CLAIMED',
}

/** Ilovaga ko'rinadigan sovrin qatori (§3.15). */
export interface AwardRewardView {
  kind: PrizeKind;
  title: LocalizedText;
  subtitle: LocalizedText | null;
}

/**
 * G'olibga berilgan sovrin (BACKEND_API.md §3.15).
 *
 * `rewards` — **berilgan paytdagi nusxa**: ilova ko'rsatadigan
 * matn va aslida beriladigan narsalar shu yerda muzlatiladi,
 * shuning uchun shablon keyin o'zgarsa ham foydalanuvchi o'ziga
 * va'da qilingan narsani oladi.
 */
@Entity('leaderboard_awards')
@Index('UQ_leaderboard_awards_user', ['periodId', 'userId'], { unique: true })
@Index('IDX_leaderboard_awards_user_status', ['userId', 'status'])
export class LeaderboardAward {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'period_id' })
  periodId: string;

  @ManyToOne(() => LeaderboardPeriodRow, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'period_id' })
  periodRow?: LeaderboardPeriodRow;

  @Column({ type: 'uuid', name: 'user_id' })
  userId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user?: User;

  @Column({ type: 'varchar', length: 16 })
  scope: LeaderboardScope;

  @Column({ type: 'varchar', length: 16 })
  period: PeriodName;

  @Column({ type: 'varchar', length: 16, name: 'period_key' })
  periodKey: string;

  @Column({ type: 'int' })
  rank: number;

  @Column({ type: 'int' })
  points: number;

  @Column({ type: 'int', default: 0 })
  participants: number;

  /** Ilovaga ko'rinadigan ro'yxat. */
  @Column({ type: 'jsonb', default: () => "'[]'" })
  rewards: AwardRewardView[];

  /**
   * Aslida beriladigan narsalar — ichki, javobga chiqmaydi.
   *
   * Alohida ustun: ilovaga ko'rinadigan matn va berish uchun
   * kerak bo'lgan kodlar bir xil narsa emas, aralashtirilsa
   * nishon kodi ommaviy javobga sizib ketardi.
   */
  @Column({ type: 'jsonb', name: 'reward_specs', default: () => "'[]'" })
  rewardSpecs: PrizeReward[];

  @Column({ type: 'varchar', length: 16, default: AwardStatus.PENDING_CLAIM })
  status: AwardStatus;

  @Column({ type: 'timestamptz', name: 'claimed_at', nullable: true })
  claimedAt: Date | null;

  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz', name: 'updated_at' })
  updatedAt: Date;
}
