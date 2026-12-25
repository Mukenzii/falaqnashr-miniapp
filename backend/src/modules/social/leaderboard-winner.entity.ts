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
import { User } from '@modules/users/entities/user.entity';
import { LeaderboardPeriodRow } from './leaderboard-period.entity';

/** G'olib nomzodining holati (social.md §8.4). */
export enum WinnerStatus {
  PENDING = 'PENDING',
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
}

/**
 * Sovrin uchun g'olib nomzodi (social.md §8.3).
 *
 * Davr yopilganda sovrinli o'rinlar uchun yaratiladi va admin
 * har birini ko'rib chiqadi. **Zaxira bilan**: rad etilgan
 * g'olibning o'rniga pastdagi ishtirokchi ko'tariladi, ya'ni
 * ro'yxat `maxPrizeRank` dan uzunroq bo'ladi.
 *
 * `snapshotRank` — muzlatilgan o'rin, o'zgarmaydi. Ko'rsatiladigan
 * `rank` esa rad etilganlarsiz **qayta hisoblanadi** va saqlanmaydi:
 * admin qarorini o'zgartirsa, u darhol siljishi kerak.
 */
@Entity('leaderboard_winners')
@Index('UQ_leaderboard_winners_user', ['periodId', 'userId'], { unique: true })
@Index('IDX_leaderboard_winners_period', ['periodId', 'snapshotRank'])
export class LeaderboardWinner {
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

  /** Muzlatilgan o'rin — qaror o'zgarsa ham o'zgarmaydi. */
  @Column({ type: 'int', name: 'snapshot_rank' })
  snapshotRank: number;

  @Column({ type: 'int' })
  points: number;

  @Column({ type: 'int', default: 0 })
  minutes: number;

  /**
   * Shu g'olibning **o'z** ro'yxatidagi ishtirokchilar soni
   * (do'stlar reytingi). Global davrda `null` — u yerda raqam
   * butun davr uchun bitta.
   */
  @Column({ type: 'int', nullable: true })
  participants: number | null;

  @Column({ type: 'varchar', length: 16, default: WinnerStatus.PENDING })
  status: WinnerStatus;

  /** Tasdiqdagi izoh yoki rad etish sababi. */
  @Column({ type: 'text', nullable: true })
  reason: string | null;

  @Column({ type: 'uuid', name: 'decided_by', nullable: true })
  decidedBy: string | null;

  @Column({ type: 'timestamptz', name: 'decided_at', nullable: true })
  decidedAt: Date | null;

  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz', name: 'updated_at' })
  updatedAt: Date;
}
