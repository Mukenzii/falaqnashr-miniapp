import { Entity, Index, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import { User } from '@modules/users/entities/user.entity';

/**
 * "Shu kuni ilovani ochdi" belgisi (B14, taqdimot 3.8) — DAU/WAU/MAU va
 * retention'ning yagona manbasi.
 *
 * Kun — Toshkent vaqti bo'yicha kalendar kuni (00:00). Gamifikatsiyadagi
 * `daily_activity` dan farqi: u faqat o'qish/tinglash va 03:00 chegarasi;
 * bu esa har qanday faollik (tokenni yangilash — ilova ochilganda).
 */
@Entity('user_activity_days')
@Index('IDX_user_activity_days_day', ['day', 'userId'])
export class UserActivityDay {
  @PrimaryColumn({ type: 'uuid', name: 'user_id' })
  userId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id', foreignKeyConstraintName: 'FK_user_activity_days_user' })
  user?: User;

  /** `YYYY-MM-DD` (Toshkent). */
  @PrimaryColumn({ type: 'date' })
  day: string;
}
