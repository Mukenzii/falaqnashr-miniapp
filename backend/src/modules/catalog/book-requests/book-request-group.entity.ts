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
import { BookRequestStatus } from './book-request.enum';

/**
 * Bir kitob haqidagi so'rovlar guruhi (`moderation.md` §5).
 *
 * `key` — normallashtirilgan matn va u **unique**: turli
 * yozilishlar bitta ish bo'lib ko'rinishi kerak.
 */
@Entity('book_request_groups')
@Index('IDX_book_request_groups_status', ['status', 'requestCount'])
export class BookRequestGroup {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index('UQ_book_request_groups_key', { unique: true })
  @Column({ type: 'varchar', length: 200 })
  key: string;

  /** Birinchi uchragan yozilish — operator shuni ko'radi. */
  @Column({ type: 'varchar', length: 200 })
  query: string;

  /** **Noyob foydalanuvchilar** soni: bir odam ikki marta so'rasa — 1. */
  @Column({ type: 'int', name: 'request_count', default: 0 })
  requestCount: number;

  @CreateDateColumn({ type: 'timestamptz', name: 'first_requested_at' })
  firstRequestedAt: Date;

  @Column({ type: 'timestamptz', name: 'last_requested_at' })
  lastRequestedAt: Date;

  @Column({ type: 'varchar', length: 16, default: BookRequestStatus.OPEN })
  status: BookRequestStatus;

  @ManyToOne(() => Book, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'book_id' })
  book: Book | null;

  @Column({ type: 'uuid', name: 'book_id', nullable: true })
  bookId: string | null;

  /** Ichki izoh (operator uchun). */
  @Column({ type: 'text', nullable: true })
  note: string | null;

  /**
   * So'raganlarga xabar yuborilgan vaqt.
   *
   * `PUBLISHED` ga **birinchi** o'tishda to'ldiriladi va
   * takroriy o'tishda xabar qayta yuborilmaydi (§5.3).
   */
  @Column({ type: 'timestamptz', name: 'notified_at', nullable: true })
  notifiedAt: Date | null;

  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz', name: 'updated_at' })
  updatedAt: Date;
}
