import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { LeaderboardScope } from './leaderboard-settings';
import { LeaderboardPeriod as PeriodName } from './period-key';

/**
 * Davr holati (social.md §8.1).
 *
 * `CLOSED` — reyting muzlatilgan, snapshot olingan.
 * `IN_REVIEW` — g'oliblar ko'rib chiqilmoqda (sovrin jadvali bor
 * davrlar uchun; sovrinlar keyingi bandda).
 * `ANNOUNCED` — g'oliblar e'lon qilingan va sovrinlar berilgan.
 */
export enum LeaderboardPeriodStatus {
  CLOSED = 'CLOSED',
  IN_REVIEW = 'IN_REVIEW',
  ANNOUNCED = 'ANNOUNCED',
}

/**
 * Yopilgan reyting davri (BACKEND_API.md §3.15, social.md §8).
 *
 * Qator **faqat davr tugagandan keyin** yaratiladi: u yopilganlik
 * belgisi ham, g'oliblarni ko'rib chiqish ildizi ham.
 *
 * Faqat **GLOBAL** davrlar yopiladi: do'stlar reytingi nisbiy
 * (har kimda o'zining ro'yxati), ya'ni umumiy snapshot ma'noga
 * ega emas (social.md §7).
 */
@Entity('leaderboard_periods')
@Index('UQ_leaderboard_periods_key', ['scope', 'period', 'periodKey'], { unique: true })
export class LeaderboardPeriodRow {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 16 })
  scope: LeaderboardScope;

  @Column({ type: 'varchar', length: 16 })
  period: PeriodName;

  /** `2026-W42` · `2026-10` · `2026`. */
  @Column({ type: 'varchar', length: 16, name: 'period_key' })
  periodKey: string;

  /** Birinchi va oxirgi kun kaliti — kechikkan hodisani tekshirish uchun. */
  @Column({ type: 'date', name: 'start_day' })
  startDay: string;

  @Column({ type: 'date', name: 'end_day' })
  endDay: string;

  @Column({ type: 'timestamptz', name: 'starts_at' })
  startsAt: Date;

  @Column({ type: 'timestamptz', name: 'ends_at' })
  endsAt: Date;

  @Column({ type: 'timestamptz', name: 'closed_at' })
  closedAt: Date;

  @Column({ type: 'varchar', length: 16, default: LeaderboardPeriodStatus.CLOSED })
  status: LeaderboardPeriodStatus;

  /** Snapshotdagi ishtirokchilar soni. */
  @Column({ type: 'int', default: 0 })
  participants: number;

  /**
   * Davr yopilgandagi sovrin jadvalining **render qilingan
   * nusxasi** (§5.4).
   *
   * Shablon keyin o'zgarsa ham, yopilgan davrning g'oliblari
   * o'sha paytdagi va'da bo'yicha oladi.
   */
  @Column({ type: 'jsonb', default: () => "'[]'" })
  tiers: unknown[];

  /** Jadvalning `requiresReview` nusxasi. */
  @Column({ type: 'boolean', name: 'requires_review', default: false })
  requiresReview: boolean;

  /** `closedAt + reviewDeadlineDays` — muddat eslatmasi uchun (§8.6). */
  @Column({ type: 'timestamptz', name: 'review_deadline', nullable: true })
  reviewDeadline: Date | null;

  @Column({ type: 'timestamptz', name: 'announced_at', nullable: true })
  announcedAt: Date | null;

  @Column({ type: 'uuid', name: 'announced_by', nullable: true })
  announcedBy: string | null;

  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz', name: 'updated_at' })
  updatedAt: Date;
}
