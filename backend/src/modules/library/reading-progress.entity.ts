import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseEntity } from '@database/entities/base.entity';
import { User } from '@modules/users/entities/user.entity';
import { Book } from '@modules/catalog/books/book.entity';
import { BookFormat } from '@modules/catalog/books/book-format.enum';

/**
 * `numeric` ustunini `number` ga o'giradi: pg drayveri aniqlikni
 * yo'qotmaslik uchun uni matn qilib qaytaradi, foiz esa 0–100 oralig'ida —
 * `Number` uchun xavfsiz.
 */
const percentTransformer = {
  to: (value: number): number => value,
  from: (value: string | number | null): number =>
    value === null ? 0 : typeof value === 'number' ? value : Number(value),
};

/**
 * O'qish/tinglash progressi (resume position). Har (user, book, format) bitta
 * yozuv — ilova davriy yangilab turadi; "Now reading" va davom ettirish
 * vidjeti shu jadvaldan.
 */
@Entity('reading_progress')
@Index(['userId', 'bookId', 'format'], { unique: true })
@Index(['userId', 'updatedAt'])
export class ReadingProgress extends BaseEntity {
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

  @Column({ type: 'enum', enum: BookFormat })
  format: BookFormat;

  /** Pozitsiya: audio — sekund; e-kitob — joylashuv (sahifa/locator raqami). */
  @Column({ type: 'int', default: 0 })
  position: number;

  /**
   * Umumiy progress foizi (0–100), **o'nlik son**.
   *
   * Butun son edi, lekin ilova `round()` qilgani uchun 94.5 → 95 bo'lib,
   * kitob "tugatildi" deb belgilanardi (§3.18). `numeric` matn sifatida
   * qaytadi — transformer bilan `number` ga o'giriladi.
   */
  @Column({ type: 'numeric', precision: 5, scale: 2, default: 0, transformer: percentTransformer })
  percent: number;

  /**
   * Bob raqami — **0 dan boshlanadi** (§3.18). AUDIO uchun asset `order`i
   * (bob o'chirilsa oraliq qolishi mumkin), EBOOK uchun `toc[]` dagi o'rin.
   * Eski ilova yubormaydi — `null`.
   */
  @Column({ type: 'int', nullable: true })
  chapterIndex: number | null;

  /** Bosma sahifa raqami (faqat ko'rsatish uchun). */
  @Column({ type: 'int', nullable: true })
  printPage: number | null;

  /**
   * Qurilma yozuvni yaratgan vaqt (oflayn rejim uchun). Eng yangisi yutadi:
   * tarmoqqa kech ulangan qurilma yangiroq progressni bosib ketmasin.
   */
  @Column({ type: 'timestamptz', nullable: true })
  clientUpdatedAt: Date | null;

  /** Oxirgi yozgan qurilma (diagnostika uchun). */
  @Column({ type: 'varchar', nullable: true })
  deviceId: string | null;

  /**
   * Kitob birinchi marta tugatilgan vaqt. **Hech qachon tozalanmaydi** —
   * qayta o'qishda foiz pasaysa ham "Tugatildi" holati va sharh qoldirish
   * huquqi saqlanadi (§3.20).
   */
  @Column({ type: 'timestamptz', nullable: true })
  finishedAt: Date | null;
}
