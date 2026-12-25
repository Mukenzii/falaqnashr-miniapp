import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  OneToOne,
  PrimaryColumn,
  UpdateDateColumn,
} from 'typeorm';
import { LocalizedText } from '@common/localization';
import { SubscriptionTier } from '@modules/subscriptions/subscription-tier.enum';
import { Series } from '../series/series.entity';
import { Book } from './book.entity';
import { EditionAvailability } from './edition-availability.enum';

/**
 * Kitobning v2 ma'lumotlari (content.md §6) — alohida jadvalda.
 *
 * Nega `books` ga ustun qo'shilmadi: admin panel backenddan **oldin**
 * deploy qilinadi va v1 `POST/PATCH /books` tanasiga yangi maydon
 * yubormaydi (content.md §0). Alohida jadval + alohida endpoint ikkala
 * oqimni bir-biridan ajratadi.
 *
 * Nega jsonb emas: `seriesId` ga FK, `(seriesId, seriesIndex)` unikalligi
 * va turkumdagi kitoblar sanog'i kerak — jsonb'da uchalasi ham qo'lda
 * tekshiriladigan bo'lib qolardi.
 *
 * `BaseEntity` dan voris olmaydi (audit jurnali kabi): bu kitobning
 * qo'shimchasi, mustaqil umri yo'q — kitob o'chsa, meta ham o'chadi.
 */
@Entity('book_v2_meta')
export class BookV2Meta {
  @PrimaryColumn({ type: 'uuid', name: 'book_id' })
  bookId: string;

  @OneToOne(() => Book, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'book_id' })
  book?: Book;

  /** Kitob tili — ilova "O'zbek til" deb ko'rsatadi. */
  @Column({ type: 'varchar', length: 10, default: 'uz' })
  language: string;

  /** "Tarjima · Falaq Nashr, 2024" — o'quvchiga birinchi ekranda. */
  @Column({ type: 'jsonb', nullable: true })
  publisherLine: LocalizedText | null;

  /**
   * Qaysi obuna darajalariga kiradi. Faqat `accessType=SUBSCRIPTION`
   * kitobda ma'noli; `GOLD` doim bor (eng yuqori daraja hammasini oladi).
   */
  @Column({ type: 'jsonb', default: () => `'["SILVER","GOLD"]'` })
  includedInTiers: SubscriptionTier[];

  @Column({ type: 'varchar', length: 16, default: EditionAvailability.AVAILABLE })
  ebookStatus: EditionAvailability;

  /** "6 soat o'qish" — admin sahifa sonidan hisoblaydi yoki qo'lda kiritadi. */
  @Column({ type: 'int', nullable: true })
  ebookReadingMinutes: number | null;

  @Column({ type: 'varchar', length: 16, default: EditionAvailability.AVAILABLE })
  audioStatus: EditionAvailability;

  @Column({ type: 'uuid', nullable: true, name: 'series_id' })
  seriesId: string | null;

  @ManyToOne(() => Series, { onDelete: 'RESTRICT', nullable: true })
  @JoinColumn({ name: 'series_id' })
  series?: Series | null;

  /** Turkumdagi tartib raqami (1 dan). Turkum ichida takrorlanmaydi. */
  @Column({ type: 'int', nullable: true })
  seriesIndex: number | null;

  /** Qo'lda tanlangan o'xshash kitoblar — `GET /books/:id/similar` da birinchi. */
  @Column({ type: 'jsonb', default: () => `'[]'` })
  similarBookIds: string[];

  // `type` aniq ko'rsatiladi: TypeORM'ning Postgres drayveri standart
  // sifatida vaqt mintaqasiz `timestamp` ni oladi, migratsiya esa
  // `timestamptz` yaratadi — `DB_SYNCHRONIZE=true` bo'lgan muhitda
  // ustun jimgina qayta yozilib, saqlangan vaqtlar siljib ketardi.
  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz', name: 'updated_at' })
  updatedAt: Date;
}
