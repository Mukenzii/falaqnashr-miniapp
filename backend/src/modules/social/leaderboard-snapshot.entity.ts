import { Column, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { User } from '@modules/users/entities/user.entity';
import { LeaderboardPeriodRow } from './leaderboard-period.entity';

/**
 * Yopilgan davrdagi o'rin (BACKEND_API.md §3.14, social.md §8.1).
 *
 * Reyting davr oxirida **muzlatiladi**: sovrin shu qatorlarga
 * tayanadi va keyingi hech qanday hodisa (kechikkan oflayn
 * ma'lumot, admin tuzatishi, sessiyani bekor qilish) uni
 * o'zgartirmaydi.
 *
 * Butun ro'yxat saqlanadi, faqat sovrinli o'rinlar emas: g'olib
 * rad etilsa keyingi ishtirokchi ko'tariladi (§8.3) va zaxira
 * shu yerdan olinadi.
 */
@Entity('leaderboard_snapshots')
@Index('UQ_leaderboard_snapshots_user', ['periodId', 'userId'], { unique: true })
@Index('IDX_leaderboard_snapshots_rank', ['periodId', 'rank'])
export class LeaderboardSnapshot {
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

  @Column({ type: 'int' })
  rank: number;

  @Column({ type: 'int' })
  points: number;

  /** Davrdagi valid daqiqalar — g'olibni ko'rib chiqishda ko'rsatiladi. */
  @Column({ type: 'int', default: 0 })
  minutes: number;

  /** Shu ochkoga yetgan moment — tenglik qoidasi (§4.2). */
  @Column({ type: 'timestamptz', name: 'first_reached_at', nullable: true })
  firstReachedAt: Date | null;
}
