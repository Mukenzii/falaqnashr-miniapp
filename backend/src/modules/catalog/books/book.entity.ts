import { Column, Entity, Index, JoinTable, ManyToMany, OneToMany } from 'typeorm';
import { BaseEntity } from '@database/entities/base.entity';
import { LocalizedText } from '@common/localization';
import { Author } from '../authors/author.entity';
import { Category } from '../categories/category.entity';
import { Collection } from '../collections/collection.entity';
import { BookEdition } from './book-edition.entity';
import { BookStatus } from './book-status.enum';
import { BookAccessType } from './book-access-type.enum';

/**
 * Kitob — katalogning markaziy obyekti. Umumiy metadata va narx shu yerda;
 * format-ga xos ma'lumotlar (audio/e-kitob) `editions` orqali.
 * Kirish modeli `accessType` bilan (FREE/SUBSCRIPTION/PURCHASE); narx faqat
 * `PURCHASE`da (UZS, butun som), aks holda `price = null`.
 */
// Ommaviy ro'yxat/sahifalash (status + sortOrder) va "recommended" (status +
// avgRating) so'rovlarini tezlashtirish uchun kompozit indekslar.
@Index(['status', 'sortOrder'])
@Index(['status', 'avgRating'])
@Entity('books')
export class Book extends BaseEntity {
  @Column({ type: 'jsonb' })
  title: LocalizedText;

  /**
   * URL uchun qisqa nom. Unikal — lekin **faqat o'chirilmaganlar orasida**
   * (`users.phone`/`googleId` kabi partial indeks). Soft-delete qilingan kitob
   * slug'ni bo'shatadi, aks holda o'sha nomdagi yangi kitob yaratib bo'lmasdi:
   * slug generatsiyasi o'chirilganlarni ko'rmaydi, indeks esa qamrab olardi.
   */
  @Index({ unique: true, where: '"slug" IS NOT NULL AND "deleted_at" IS NULL' })
  @Column({ type: 'varchar', nullable: true })
  slug: string | null;

  @Column({ type: 'jsonb', nullable: true })
  description: LocalizedText | null;

  /** Muqova rasmi (R2 storage — keyingi bosqich). */
  @Column({ type: 'varchar', nullable: true })
  coverUrl: string | null;

  /**
   * Kirish modeli: FREE / SUBSCRIPTION / PURCHASE. Default — PURCHASE
   * (obunaga opt-in). Kirish qoidasi access qatlamida hal qilinadi (keyingi bosqich).
   */
  @Column({ type: 'enum', enum: BookAccessType, default: BookAccessType.PURCHASE })
  accessType: BookAccessType;

  /**
   * Narx — UZS, butun som. Faqat `PURCHASE`da to'ldiriladi, aks holda `null`.
   *
   * B5 dan beri — **ikkala format** (`BOTH`) narxi. v1 ilovalar faqat
   * shu maydonni ko'radi va formatsiz sotib oladi, ya'ni ular uchun
   * hech narsa o'zgarmaydi.
   */
  @Column({ type: 'int', nullable: true })
  price: number | null;

  /**
   * Faqat elektron variant narxi (B5). `null` — alohida sotilmaydi,
   * faqat "ikkalasi" (`price`). Hisob — `book-pricing.ts`.
   */
  @Column({ type: 'int', name: 'ebook_price', nullable: true })
  ebookPrice: number | null;

  /** Faqat audio variant narxi (B5). `null` — alohida sotilmaydi. */
  @Column({ type: 'int', name: 'audio_price', nullable: true })
  audioPrice: number | null;

  /**
   * Eksklyuziv davr tugashi (B6, taqdimot 3.2): shu paytdan boshlab
   * `PURCHASE` kitob **obunaga o'tadi** (`accessType = SUBSCRIPTION`,
   * narxlar tozalanadi). O'tkazishni soatlik ish qiladi
   * (`BookExclusivityService`), sana o'tgan bo'lsa saqlashda darhol.
   *
   * Sotib olganlar huquqi saqlanadi — `AccessService` obuna
   * kitobida ham xaridni tekshiradi. Ustun o'tgandan keyin ham
   * qoladi: "qachon obunaga qo'shilgan" tarixi.
   */
  @Column({ type: 'timestamptz', name: 'subscription_from', nullable: true })
  subscriptionFrom: Date | null;

  /**
   * Fiskalizatsiya (Payme soliq cheki) — MXIK/ИКПУ kodi (tasnif.soliq.uz).
   * Bo'sh bo'lsa `.env` dagi global default ishlatiladi.
   *
   * `select: false` — uchala fiskal maydon ham **ataylab** standart
   * tanlovdan tashqarida: `GET /books/:id` ochiq (token kerak emas) va
   * xom entity qaytaradi, ya'ni soliq kodlari to'ldirilishi bilan ular
   * ommaviy API'ga chiqib ketardi. Kerak bo'lgan ikki joy ularni aniq
   * so'raydi: Payme cheki (`PurchaseService.getPaymentInfo`) va admin
   * kitob formasi.
   */
  @Column({ select: false, type: 'varchar', nullable: true })
  mxikCode: string | null;

  /** Fiskalizatsiya — mahsulot o'lchov birligi kodi (MXIK'ga bog'liq package_code). */
  @Column({ select: false, type: 'varchar', nullable: true })
  packageCode: string | null;

  /** Fiskalizatsiya — QQS foizi (masalan 12; QQS'siz bo'lsa 0). */
  @Column({ select: false, type: 'int', nullable: true })
  vatPercent: number | null;

  @Column({ type: 'int', nullable: true })
  publishedYear: number | null;

  @Column({ type: 'varchar', length: 20, nullable: true })
  isbn: string | null;

  @Column({ type: 'int', default: 0 })
  sortOrder: number;

  /** Holat: DRAFT → PROCESSING → PUBLISHED. Ommaviy katalog faqat PUBLISHED. */
  @Column({ type: 'enum', enum: BookStatus, default: BookStatus.DRAFT })
  status: BookStatus;

  /** O'rtacha reyting (0–5, 2 kasr) — sharh o'zgarganda qayta hisoblanadi. */
  @Column({ type: 'numeric', precision: 3, scale: 2, default: 0 })
  avgRating: string;

  /** Sharhlar soni (denormalizatsiya — katalog kartochkasida tez o'qish). */
  @Column({ type: 'int', default: 0 })
  reviewCount: number;

  /** Mualliflar — N:M (bir kitobda bir yoki bir nechta muallif bo'lishi mumkin). */
  @ManyToMany(() => Author)
  @JoinTable({ name: 'book_authors' })
  authors: Author[];

  @ManyToMany(() => Category)
  @JoinTable({ name: 'book_categories' })
  categories: Category[];

  @ManyToMany(() => Collection)
  @JoinTable({ name: 'book_collections' })
  collections: Collection[];

  @OneToMany(() => BookEdition, (edition) => edition.book, { cascade: true })
  editions: BookEdition[];
}
