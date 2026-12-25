import { Column, Entity, JoinColumn, ManyToOne, PrimaryColumn, UpdateDateColumn } from 'typeorm';
import { User } from '@modules/users/entities/user.entity';
import { DayKey } from './day-key';

/**
 * Bir kunlik faollik yig'indisi (BACKEND_API.md §4.8).
 *
 * Kun chegarasi — 03:00 Toshkent (`day-key.ts`), ya'ni yarim tundan
 * keyin o'qilgan vaqt o'tgan kunga tushadi. Jadval sessiyalardan
 * **hosila**, lekin saqlanadi: bosh sahifa, seriya va reyting uni
 * har so'rovda o'qiydi, sessiyalarni qayta yig'ish esa qimmat.
 *
 * `goalMinutesSnapshot` — maqsad o'sha kuni nechta daqiqa bo'lgani.
 * Foydalanuvchi maqsadni ko'tarsa, kecha bajarilgan kun qayta
 * "bajarilmagan" bo'lib qolmasligi kerak.
 */
@Entity('daily_activity')
export class DailyActivity {
  @PrimaryColumn({ type: 'uuid', name: 'user_id' })
  userId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user?: User;

  @PrimaryColumn({ type: 'varchar', length: 10, name: 'day_key' })
  dayKey: DayKey;

  @Column({ type: 'int', name: 'reading_seconds', default: 0 })
  readingSeconds: number;

  @Column({ type: 'int', name: 'listening_seconds', default: 0 })
  listeningSeconds: number;

  /** To'liq daqiqalar — `(reading + listening) / 60`, qoidalar dvigateli shundan oziqlanadi. */
  @Column({ type: 'int', name: 'valid_minutes', default: 0 })
  validMinutes: number;

  @Column({ type: 'int', default: 0 })
  pages: number;

  @Column({ type: 'int', name: 'goal_minutes_snapshot', nullable: true })
  goalMinutesSnapshot: number | null;

  @Column({ type: 'boolean', name: 'goal_met', default: false })
  goalMet: boolean;

  /** Kun muzlatgich bilan qoplanganmi (seriya uzilmasin). */
  @Column({ type: 'boolean', default: false })
  frozen: boolean;

  /** Shu kuni berilgan yong'oq — ledger yig'indisining keshi. */
  @Column({ type: 'int', default: 0 })
  acorns: number;

  @Column({ type: 'timestamptz', name: 'first_goal_at', nullable: true })
  firstGoalAt: Date | null;

  @UpdateDateColumn({ type: 'timestamptz', name: 'updated_at' })
  updatedAt: Date;
}
