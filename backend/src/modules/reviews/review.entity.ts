import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseEntity } from '@database/entities/base.entity';
import { User } from '@modules/users/entities/user.entity';
import { Book } from '@modules/catalog/books/book.entity';
import { ReviewAutoFlag, ReviewStatus } from './review-status.enum';

/**
 * Kitob sharhi va reytingi. Har foydalanuvchi har kitobga bitta sharh
 * (unique userId+bookId) — qayta yuborilsa yangilanadi (upsert).
 */
@Entity('reviews')
@Index(['userId', 'bookId'], { unique: true })
@Index(['bookId', 'createdAt'])
// Adminka ro'yxati holat bo'yicha filtrlaydi, ommaviy ro'yxat esa
// ko'rinadigan holatlarni kitob bo'yicha tanlaydi.
@Index('IDX_reviews_status_created', ['status', 'createdAt'])
@Index('IDX_reviews_book_status', ['bookId', 'status'])
export class Review extends BaseEntity {
  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user: User;

  @Column({ type: 'uuid' })
  userId: string;

  @ManyToOne(() => Book, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'bookId' })
  book: Book;

  @Column({ type: 'uuid' })
  bookId: string;

  /** Reyting: 1–5. */
  @Column({ type: 'smallint' })
  rating: number;

  /** Sharh matni (ixtiyoriy — faqat reyting ham bo'lishi mumkin). */
  @Column({ type: 'text', nullable: true })
  text: string | null;

  // ── Admin javobi (har sharhga bitta; hammaga ko'rinadi) ──────────

  /** Admin javob matni (yo'q bo'lsa null). */
  @Column({ type: 'text', nullable: true })
  adminReply: string | null;

  /** Javob berilgan (yoki oxirgi tahrirlangan) vaqt. */
  @Column({ type: 'timestamptz', nullable: true })
  adminReplyAt: Date | null;

  /** Javob bergan admin (o'chirilsa null qoladi, javob saqlanadi). */
  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'adminReplyById' })
  adminReplyBy: User | null;

  @Column({ type: 'uuid', nullable: true })
  adminReplyById: string | null;

  // ── Moderatsiya (`moderation.md` §4) ─────────────────────────────

  /**
   * Moderatsiya holati.
   *
   * Yangi sharh `PENDING`: `POST` rejimida u darhol ko'rinadi,
   * `PRE` rejimida esa tasdiqlanguncha yashirin. Migratsiyada
   * eski sharhlar `APPROVED` bo'ldi (backfill yo'q, qaror 8).
   */
  @Column({ type: 'varchar', length: 16, default: ReviewStatus.PENDING })
  status: ReviewStatus;

  /** Yashirish sababi yoki tasdiq izohi (`AUTO: LINK` kabi). */
  @Column({ type: 'text', name: 'moderation_reason', nullable: true })
  moderationReason: string | null;

  @Column({ type: 'timestamptz', name: 'moderated_at', nullable: true })
  moderatedAt: Date | null;

  /** Qaror qabul qilgan admin; avto-moderatsiyada `null`. */
  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'moderated_by_id' })
  moderatedBy: User | null;

  @Column({ type: 'uuid', name: 'moderated_by_id', nullable: true })
  moderatedById: string | null;

  /** Avto-moderatsiya signallari (§7.3). */
  @Column({ type: 'text', name: 'auto_flags', array: true, default: () => "'{}'" })
  autoFlags: ReviewAutoFlag[];
}
