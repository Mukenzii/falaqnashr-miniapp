import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseEntity } from '@database/entities/base.entity';
import { User } from '@modules/users/entities/user.entity';
import { Book } from '@modules/catalog/books/book.entity';
import { BookFormat } from '@modules/catalog/books/book-format.enum';

/**
 * Xatcho'pning aniq joylashuvi. Nomlar iqtiboslardagi `locator` bilan
 * bir xil (§3.26) — ilova ikkalasini bir xil mantiq bilan ishlatadi.
 */
export interface BookmarkLocator {
  /** Matn blokining tartib raqami. */
  blockStart: number;
  /** Blok ichidagi belgi siljishi. */
  offStart: number;
  /** Quyidagilari ixtiyoriy — iqtibos locatoridan meros (§3.26). */
  blockEnd?: number;
  offEnd?: number;
  percent?: number;
  chapterIndex?: number;
  printPage?: number;
}

/**
 * `numeric` ustunini `number` ga o'giradi: pg drayveri uni matn qilib
 * qaytaradi. `null` — foiz berilmagan (AUDIO xatcho'pi yoki eski yozuv).
 */
export const percentTransformer = {
  to: (value: number | null): number | null => value,
  from: (value: string | number | null): number | null =>
    value === null ? null : typeof value === 'number' ? value : Number(value),
};

/** Xatcho'p — audio (sekund) yoki e-kitob (joylashuv) pozitsiyasi + izoh. */
@Entity('bookmarks')
@Index(['userId', 'bookId'])
export class Bookmark extends BaseEntity {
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

  /**
   * Ilova bergan idempotentlik kaliti (§3.27, mobil feedback #13).
   *
   * Takrorlanishni **joy bo'yicha** aniqlab bo'lmaydi: AUDIO da
   * `position` — bob ichidagi sekund (turli boblarda bir xil
   * qiymat bo'ladi), EBOOK da esa qurilma sahifasi (bir xil
   * sahifa raqami turli qurilmalarda turli joyni ko'rsatadi).
   * Shuning uchun kalitni ilova beradi: qayta urinish o'sha
   * `clientId` bilan keladi va yangi yozuv yaratilmaydi.
   *
   * `null` — eski ilova yubormaydi, u avvalgidek ishlaydi
   * (dedup yo'q). `(userId, clientId)` juftligi qisman unikal
   * indeks bilan qo'riqlanadi.
   */
  @Column({ type: 'varchar', length: 64, nullable: true })
  clientId: string | null;

  /** Pozitsiya: audio — sekund; e-kitob — joylashuv. */
  @Column({ type: 'int' })
  position: number;

  /** Ixtiyoriy izoh/sarlavha. */
  @Column({ type: 'varchar', length: 300, nullable: true })
  note: string | null;

  /**
   * Bob raqami — **0 dan** (AUDIO uchun, §3.27). `position` esa shu bob
   * ichidagi soniya. Eski yozuvlarda `null`: hozirgi ilova boshqa bob
   * xatcho'pini joriy bob ichida `seek` qiladi va noto'g'ri joyga
   * sakraydi — shuni tuzatish uchun qo'shildi.
   */
  @Column({ type: 'int', nullable: true })
  chapterIndex: number | null;

  /**
   * Kitob bo'yicha foiz (EBOOK uchun) — **qurilmadan mustaqil** joy,
   * o'nlik son. `position` qurilma sahifasi bo'lgani uchun boshqa
   * qurilmada boshqa joyni ko'rsatadi.
   */
  @Column({
    type: 'numeric',
    precision: 5,
    scale: 2,
    nullable: true,
    transformer: percentTransformer,
  })
  percent: number | null;

  /**
   * Aniq sakrash uchun joylashuv — iqtiboslar bilan bir xil nomlar
   * (§3.26). Maydonlar chegaralari bilan tekshiriladi, lekin qiymatlar
   * **o'zgartirilmasdan** saqlanadi.
   */
  @Column({ type: 'jsonb', nullable: true })
  locator: BookmarkLocator | null;
}
