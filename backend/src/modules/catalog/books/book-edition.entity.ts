import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseEntity } from '@database/entities/base.entity';
import { TocEntry } from '@modules/content/toc.types';
import { Book } from './book.entity';
import { BookFormat } from './book-format.enum';

/**
 * Kitobning bitta formati (audio yoki e-kitob) va unga xos metadata.
 * Fayllar (audio treklari, epub/pdf) keyingi bosqichda R2 bilan qo'shiladi.
 * Bir kitobda har format ko'pi bilan bir marta — xizmat darajasida ham, va
 * (bookId, format) unikal indeksi bilan DB darajasida ham kafolatlanadi.
 */
@Index(['bookId', 'format'], { unique: true, where: '"deleted_at" IS NULL' })
@Entity('book_editions')
export class BookEdition extends BaseEntity {
  @ManyToOne(() => Book, (book) => book.editions, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'bookId' })
  book: Book;

  @Column({ type: 'uuid' })
  bookId: string;

  @Column({ type: 'enum', enum: BookFormat })
  format: BookFormat;

  /** Diktor (faqat audio). */
  @Column({ type: 'varchar', nullable: true })
  narrator: string | null;

  /** Umumiy davomiylik, sekund (faqat audio). */
  @Column({ type: 'int', nullable: true })
  durationSeconds: number | null;

  /** Sahifalar soni (faqat e-kitob). */
  @Column({ type: 'int', nullable: true })
  pageCount: number | null;

  /**
   * E-kitob mundarijasi (TOC) — backend EPUB'dan ajratadi, admin tahrirlaydi.
   * Har element: { title, anchor (toza-matn parchasi), percent }. Bo'sh/null —
   * mundarija yo'q.
   */
  @Column({ type: 'jsonb', nullable: true })
  toc: TocEntry[] | null;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;
}
