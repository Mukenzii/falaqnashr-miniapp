import {
  Column,
  Entity,
  Index,
  JoinColumn,
  OneToOne,
  PrimaryColumn,
  UpdateDateColumn,
} from 'typeorm';
import { User } from '@modules/users/entities/user.entity';

/**
 * Reytingdagi ko'rinish (§3.14).
 *
 * Tip ijtimoiy moduldan **ko'chirilmaydi**: gamifikatsiya
 * ijtimoiy modulga bog'lanmasligi kerak (bog'liqlik bir
 * tomonlama), entity esa qiymatni faqat saqlaydi.
 */
export type LeaderboardVisibility = 'PUBLIC' | 'ANONYMOUS' | 'HIDDEN';

/**
 * Foydalanuvchining gamifikatsiya holati.
 *
 * `acornsTotal` — `acorn_ledger` yig'indisining **keshi**: bosh
 * sahifa, profil va reyting uni har so'rovda ko'rsatadi, butun
 * ledgerni qayta yig'ish esa vaqt o'tgani sari qimmatlashadi.
 * Ledger haqiqat manbai bo'lib qoladi va ikkalasi **faqat birga**,
 * bitta tranzaksiyada o'zgaradi.
 *
 * Avatar va reyting maydonlari o'z bosqichlarida qo'shiladi.
 */
@Entity('user_gamification')
export class UserGamification {
  @PrimaryColumn({ type: 'uuid', name: 'user_id' })
  userId: string;

  /** Entity darajasida ham — `synchronize` FK'ni o'chirib yubormasin. */
  @OneToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user?: User;

  @Column({ type: 'int', name: 'acorns_total', default: 0 })
  acornsTotal: number;

  /**
   * Berilgan darajaning **kodi** (§3.6).
   *
   * Yig'indidan hisoblab olinmaydi, saqlanadi: daraja o'z-o'zidan
   * pasaymaydi — admin chegarani ko'tarsa ham olingan daraja va u
   * ochgan narsalar foydalanuvchida qoladi.
   *
   * Raqam emas, **kod**: `levels[].number` massivdagi o'rni, ya'ni
   * admin o'rtadagi pog'onani o'chirsa yuqoridagilar qayta
   * raqamlanadi va saqlangan raqam boshqa pog'onaga ishora
   * qilib qolardi.
   *
   * `null` — hali hech qanday daraja berilmagan (yangi
   * foydalanuvchi): daraja yong'oq bo'yicha hisoblanadi.
   */
  @Column({ type: 'varchar', length: 64, name: 'level_code', nullable: true })
  levelCode: string | null;

  // ── Kunlik maqsad va eslatma (§3.3) ────────────────────────────

  /**
   * Bugungi maqsad (daqiqa).
   *
   * `null` — hali hech qachon sozlanmagan: o'qishda `dailyGoal`
   * sozlamasining standart varianti ishlatiladi. Qiymatni nusxalab
   * qo'ymaymiz, chunki admin standartni o'zgartirsa hali tanlov
   * qilmagan foydalanuvchilar yangisini olishi kerak.
   */
  @Column({ type: 'int', name: 'goal_minutes', nullable: true })
  goalMinutes: number | null;

  /** Kutilayotgan maqsad — `pendingGoalFrom` kunidan kuchga kiradi. */
  @Column({ type: 'int', name: 'pending_goal_minutes', nullable: true })
  pendingGoalMinutes: number | null;

  @Column({ type: 'varchar', length: 10, name: 'pending_goal_from', nullable: true })
  pendingGoalFrom: string | null;

  /** Eslatma push'ining yagona manbai (§3.3) — faqat `PUT /me/goal` yozadi. */
  @Column({ type: 'boolean', name: 'reminder_enabled', nullable: true })
  reminderEnabled: boolean | null;

  /** `HH:mm`, Toshkent vaqti bo'yicha. */
  @Column({ type: 'varchar', length: 5, name: 'reminder_time', nullable: true })
  reminderTime: string | null;

  // ── Seriya va muzlatgich (§3.4) ────────────────────────────────

  @Column({ type: 'int', name: 'streak_current', default: 0 })
  streakCurrent: number;

  @Column({ type: 'int', name: 'streak_best', default: 0 })
  streakBest: number;

  /** Seriyaga kirgan oxirgi kun (maqsad bajarilgan yoki muzlatilgan). */
  @Column({ type: 'varchar', length: 10, name: 'streak_last_day_key', nullable: true })
  streakLastDayKey: string | null;

  /** Natijasi hal qilingan oxirgi kun — kun yopish shundan keyin boshlanadi. */
  @Column({ type: 'varchar', length: 10, name: 'streak_closed_through', nullable: true })
  streakClosedThrough: string | null;

  @Column({ type: 'int', name: 'freezes_available', default: 0 })
  freezesAvailable: number;

  // ── Anti-cheat kuzatuvi (moderation.md §2.8) ──────────────

  /**
   * Kuzatuv sababi; `null` — kuzatuvda emas.
   *
   * Foydalanuvchiga **ko'rinmaydi** va hech narsani
   * cheklamaydi: bu faqat operator ro'yxati uchun belgi.
   */
  @Column({ type: 'text', name: 'watch_reason', nullable: true })
  watchReason: string | null;

  @Index('idx_user_gamification_watched', { where: 'watched_at IS NOT NULL' })
  @Column({ type: 'timestamptz', name: 'watched_at', nullable: true })
  watchedAt: Date | null;

  /** Kuzatuvga olgan admin. */
  @Column({ type: 'uuid', name: 'watched_by', nullable: true })
  watchedBy: string | null;

  // ── Reyting (§3.14, moderation.md §2.4) ───────────────────────

  /**
   * Global reytingda qanday ko'rinadi.
   *
   * `null` — foydalanuvchi tanlamagan: `leaderboards`
   * sozlamasidagi `globalParticipationDefault` amal qiladi.
   * Standartni qatorga nusxalab qo'yish admin uni
   * o'zgartirganda eski foydalanuvchilarni eskisida
   * qoldirardi.
   */
  @Column({ type: 'varchar', length: 16, name: 'leaderboard_visibility', nullable: true })
  leaderboardVisibility: LeaderboardVisibility | null;

  /** Global reytingdan chetlatilgan (admin, §2.4). */
  @Column({ type: 'boolean', name: 'leaderboard_ban_global', default: false })
  leaderboardBanGlobal: boolean;

  /** Do'stlar reytingidan chetlatilgan — globaldan **alohida**. */
  @Column({ type: 'boolean', name: 'leaderboard_ban_friends', default: false })
  leaderboardBanFriends: boolean;

  /** `YYYY-MM-DD` — shu o'qish kuni oxirigacha; `null` — muddatsiz. */
  @Column({ type: 'date', name: 'leaderboard_ban_until', nullable: true })
  leaderboardBanUntil: string | null;

  @Column({ type: 'text', name: 'leaderboard_ban_reason', nullable: true })
  leaderboardBanReason: string | null;

  @Index('idx_user_gamification_lb_banned', { where: 'leaderboard_banned_at IS NOT NULL' })
  @Column({ type: 'timestamptz', name: 'leaderboard_banned_at', nullable: true })
  leaderboardBannedAt: Date | null;

  @Column({ type: 'uuid', name: 'leaderboard_banned_by', nullable: true })
  leaderboardBannedBy: string | null;

  @UpdateDateColumn({ type: 'timestamptz', name: 'updated_at' })
  updatedAt: Date;
}
