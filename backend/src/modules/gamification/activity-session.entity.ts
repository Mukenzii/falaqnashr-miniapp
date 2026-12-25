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
import { Book } from '@modules/catalog/books/book.entity';
import { BookEdition } from '@modules/catalog/books/book-edition.entity';
import { BookFormat } from '@modules/catalog/books/book-format.enum';
import { User } from '@modules/users/entities/user.entity';
import { SessionReviewStatus } from './session-review.enum';

/**
 * `numeric` ustunini `number` ga o'giradi.
 *
 * pg drayveri aniqlikni yo'qotmaslik uchun `numeric` ni **matn**
 * qilib qaytaradi: transformersiz `startPercent` deklaratsiyada
 * `number`, ish vaqtida esa `"97.00"` bo'lardi va ustidagi har
 * qanday arifmetika jimgina noto'g'ri ishlardi.
 * `ReadingProgress.percent` da ham shunday.
 */
const percentTransformer = {
  to: (value: number | null): number | null => value,
  from: (value: string | number | null): number | null =>
    value === null ? null : typeof value === 'number' ? value : Number(value),
};

/** Sessiya qanday yopilgani — anti-cheat tahlili uchun. */
export enum SessionClosedBy {
  /** Ilova `POST …/end` yubordi. */
  CLIENT = 'CLIENT',
  /** `end` kelmadi, server `sessionIdleTimeoutSec` dan keyin yopdi (§4.2). */
  TIMEOUT = 'TIMEOUT',
  /** Sessiya davomida kitobga kirish huquqi yo'qoldi (obuna tugadi). */
  ACCESS_LOST = 'ACCESS_LOST',
}

/**
 * O'qish/tinglash sessiyasi (BACKEND_API.md §4.8).
 *
 * `BaseEntity` dan voris olmaydi: sessiya — hodisa yozuvi, soft-delete
 * va tiklash ma'noga ega emas. `clientSessionId` ilova tomonidan
 * yaratiladi va `(userId, clientSessionId)` unikal — qayta yuborilgan
 * `POST /activity/sessions` yangi sessiya ochmaydi (§4.5).
 */
@Entity('activity_sessions')
@Index(['userId', 'clientSessionId'], { unique: true })
@Index(['userId', 'startedAt'])
// Operator navbati: ochiq ishlar, eng yangisidan boshlab.
// **Entity'da e'lon qilinishi shart** — aks holda dev'dagi
// `DB_SYNCHRONIZE` uni "ortiqcha" deb o'chirib yuboradi va
// keyingi `migration:generate` `DROP INDEX` ni ishlab chiqarib,
// uni proddan ham olib tashlardi.
@Index('IDX_sessions_review', ['reviewStatus', 'startedAt'])
// `MULTI_ACCOUNT_DEVICE` signali "shu qurilmada 30 kun ichida necha
// akkaunt" deb so'raydi va bu so'rov sessiya yopilish yo'lida
// (`POST /activity/sessions/:id/end`) turadi — indekssiz jadvalning
// katta qismini skanerlardi.
@Index('IDX_sessions_device', ['deviceId', 'startedAt'])
// `/books/popular` agregati uchun (§3.21): `started_at` oynasi +
// `book_id` bo'yicha guruhlash. Usiz so'rov butun jadvalni skanerlab
// HashAggregate qilardi, jadval esa har o'qish sessiyasida o'sadi.
//
// **Metadata'da e'lon qilinadi**, aks holda `DB_SYNCHRONIZE=true`
// bo'lgan dev bazasida TypeORM uni nom bo'yicha topa olmay
// o'chirib tashlardi (`IDX_sessions_review` izohi bilan bir xil
// sabab).
@Index('IDX_sessions_popular', ['startedAt', 'bookId'])
export class ActivitySession {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'user_id' })
  userId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user?: User;

  @Column({ type: 'varchar', length: 64, name: 'client_session_id' })
  clientSessionId: string;

  @Column({ type: 'uuid', name: 'book_id' })
  bookId: string;

  @ManyToOne(() => Book, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'book_id' })
  book?: Book;

  @Column({ type: 'uuid', name: 'edition_id', nullable: true })
  editionId: string | null;

  @ManyToOne(() => BookEdition, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'edition_id' })
  edition?: BookEdition | null;

  @Column({ type: 'enum', enum: BookFormat })
  format: BookFormat;

  @Column({ type: 'varchar', length: 128, name: 'device_id', nullable: true })
  deviceId: string | null;

  @Column({ type: 'timestamptz', name: 'started_at' })
  startedAt: Date;

  @Column({ type: 'timestamptz', name: 'ended_at', nullable: true })
  endedAt: Date | null;

  @Column({ type: 'enum', enum: SessionClosedBy, name: 'closed_by', nullable: true })
  closedBy: SessionClosedBy | null;

  /** Oxirgi qabul qilingan heartbeat — idle timeout shundan o'lchanadi. */
  @Column({ type: 'timestamptz', name: 'last_heartbeat_at', nullable: true })
  lastHeartbeatAt: Date | null;

  /**
   * Kitobga kirish huquqi oxirgi marta qachon tekshirilgani.
   *
   * Sessiya uzoq ochiq turishi mumkin, obuna esa shu orada
   * tugashi mumkin — tekshiruv vaqti-vaqti bilan takrorlanadi.
   */
  @Column({ type: 'timestamptz', name: 'access_checked_at', nullable: true })
  accessCheckedAt: Date | null;

  /** Oxirgi hisobga olingan `seq`; takror yoki orqaga ketgan `seq` e'tiborsiz (§4.5). */
  @Column({ type: 'int', name: 'last_seq', default: 0 })
  lastSeq: number;

  /** Ilova yuborgan intervallar yig'indisi (filtrlanmagan). */
  @Column({ type: 'int', name: 'raw_seconds', default: 0 })
  rawSeconds: number;

  /** Anti-cheat filtridan o'tgan soniyalar — hisob-kitob shundan boradi. */
  @Column({ type: 'int', name: 'accepted_seconds', default: 0 })
  acceptedSeconds: number;

  @Column({ type: 'int', name: 'pages_valid', default: 0 })
  pagesValid: number;

  /**
   * Ilova da'vo qilgan sahifa o'tishlari soni.
   *
   * `pages_valid` dan farqi tez varaqlash **ulushi** signali uchun
   * kerak (`autoFlagRules.fastPageTurnSharePercent`): "yarmi juda
   * tez varaqlangan" degan gapni maxrajsiz aytib bo'lmaydi.
   */
  @Column({ type: 'int', name: 'pages_claimed', default: 0 })
  pagesClaimed: number;

  /** Ularning `minSecondsPerPage` dan tez bo'lgani. */
  @Column({ type: 'int', name: 'pages_fast', default: 0 })
  pagesFast: number;

  /** Shu sessiyada berilgan yong'oq (§4.2 `session.acornsEarned`). */
  @Column({ type: 'int', name: 'acorns_earned', default: 0 })
  acornsEarned: number;

  @Column({
    type: 'numeric',
    precision: 5,
    scale: 2,
    name: 'start_percent',
    nullable: true,
    transformer: percentTransformer,
  })
  startPercent: number | null;

  @Column({
    type: 'numeric',
    precision: 5,
    scale: 2,
    name: 'end_percent',
    nullable: true,
    transformer: percentTransformer,
  })
  endPercent: number | null;

  /** Kesilgan soniyalarning sabablari (`computeAcceptedSeconds().reasons`). */
  @Column({ type: 'text', array: true, default: () => "'{}'" })
  flags: string[];

  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz', name: 'updated_at' })
  updatedAt: Date;

  // ── Operator ko'rib chiqishi (`moderation.md` §3) ───────────────

  /**
   * Ko'rib chiqish holati.
   *
   * `null` — bayroq yo'q, ko'riladigan narsa ham yo'q. Bayroq
   * paydo bo'lishi bilan `OPEN`, so'ng operator qarori:
   * `DISMISSED` (normal) yoki `CONFIRMED` (yong'oq qaytarildi).
   */
  @Column({ type: 'varchar', length: 16, name: 'review_status', nullable: true })
  reviewStatus: SessionReviewStatus | null;

  @Column({ type: 'text', name: 'review_reason', nullable: true })
  reviewReason: string | null;

  @Column({ type: 'timestamptz', name: 'reviewed_at', nullable: true })
  reviewedAt: Date | null;

  @Column({ type: 'uuid', name: 'reviewed_by', nullable: true })
  reviewedBy: string | null;

  /**
   * Haqiqatan qaytarib olingan yong'oq.
   *
   * **Diqqat:** sessiya yo'lida balans nolda to'xtamaydi —
   * foydalanuvchi yong'oqni allaqachon sarflagan bo'lsa,
   * `acorns_total` manfiyga tushadi. Taklif yo'lida esa
   * (`admin-invites.service`) qaytarish balansgacha qisqaradi.
   * Ikki xil xatti-harakat — hal qilinishi kerak
   * (`V2_ROADMAP` dagi ochiq qarorlar).
   */
  @Column({ type: 'int', name: 'acorns_revoked', default: 0 })
  acornsRevoked: number;
}
