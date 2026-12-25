import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseEntity } from '@database/entities/base.entity';
import { User } from '@modules/users/entities/user.entity';
import { Book } from '@modules/catalog/books/book.entity';

/** `text` va `note` ustunlari `text` turida, lekin kirishda cheklanadi. */
export const HIGHLIGHT_TEXT_MAX = 2000;
export const HIGHLIGHT_NOTE_MAX = 1000;
export const HIGHLIGHT_CATEGORY_MAX = 32;
export const HIGHLIGHT_CLIENT_ID_MAX = 64;

/**
 * Belgilangan matnning joyi (BACKEND_API.md §3.26).
 *
 * Nomlar xatcho'p `locator` i bilan **bir xil** (`BookmarkLocator`) —
 * ilova ikkalasini bir xil mantiq bilan ishlatadi. Server uni
 * o'zgartirmay saqlaydi va hisob-kitob qilmaydi: blok/siljish
 * ma'nosi `epub-reader-blocks` shartnomasiga tegishli.
 *
 * `percent` **zaxira**: clean-text shartnomasi o'zgarsa blok
 * raqamlari siljiydi, foiz esa kitob bo'yicha o'z o'rnini saqlaydi.
 */
export interface HighlightLocator {
  blockStart: number;
  offStart: number;
  blockEnd: number;
  offEnd: number;
  percent?: number;
  chapterIndex?: number;
  printPage?: number;
}

/**
 * Iqtibos/belgilash — turkum, matn va izoh (§3.26).
 *
 * Ilgari faqat qurilmada (Hive) edi, shuning uchun yong'oq ham,
 * `Iqtibosshunos` nishoni ham hisoblanmasdi.
 *
 * Soft-delete **ataylab** (`BaseEntity`): ilova oflayn ishlaydi va
 * `?updatedSince=` bilan o'chirilganlarni ham so'raydi — qator
 * butunlay yo'q bo'lsa, boshqa qurilmadagi nusxa o'chirilganini
 * hech qachon bilmasdi.
 */
@Entity('highlights')
// Indekslar **nom bilan va metadata'da** e'lon qilinadi
// (`acorn-ledger.entity.ts` dagi naqsh). Ikki sabab:
//
// 1. `DB_SYNCHRONIZE=true` bo'lgan dev bazasida TypeORM DB
//    indekslarini metadata bilan **nom bo'yicha** solishtiradi va
//    mos kelmaganini **o'chirib tashlaydi**. E'lon qilinmasa,
//    migratsiyadan keyingi birinchi ko'tarilishda uchala indeks
//    ham yo'qolar va qisman unikal cheklov bilan birga `clientId`
//    idempotentligi jimgina ishdan chiqardi — prodda esa ishlab
//    turardi, ya'ni xato faqat devda va ko'rinmas holda bo'lardi.
// 2. Nomlar migratsiyadagi bilan bir xil, aks holda keyingi
//    migratsiyaning `DROP INDEX "IDX_highlights_user_book"` i
//    prodda ishlab, bootstrap qilingan muhitda yiqilardi.
@Index('IDX_highlights_user_book', ['userId', 'bookId'])
@Index('UQ_highlights_user_client', ['userId', 'clientId'], {
  unique: true,
  where: '"clientId" IS NOT NULL',
})
@Index('IDX_highlights_user_updated', ['userId', 'updatedAt'])
export class Highlight extends BaseEntity {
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

  /**
   * Qaysi nashrda belgilangan (ixtiyoriy).
   *
   * FK **qo'yilmaydi**: nashr arxivlanib o'chirilsa, iqtibos
   * foydalanuvchining o'z yozuvi bo'lib qolishi kerak.
   */
  @Column({ type: 'uuid', nullable: true })
  editionId: string | null;

  /**
   * Ilova yaratgan kalit — `(userId, clientId)` unikal (§3.26).
   *
   * UUID shart emas: mavjud lokal id'lar `mikrosekund_tasodifiy`
   * ko'rinishida. Oflaynda yaratilib keyin yuborilgan iqtibos
   * ikkilanmasligi uchun idempotentlik shu kalit bo'yicha.
   */
  @Column({ type: 'varchar', length: HIGHLIGHT_CLIENT_ID_MAX, nullable: true })
  clientId: string | null;

  /**
   * Turkum kodi (`quoteCategories` sozlamasidagi `code`).
   *
   * Enum **emas**: turkumlarni admin qo'shadi va arxivlaydi
   * (`content.md` §2), enum esa har yangi turkumda migratsiya
   * talab qilardi. Tekshiruv sozlama ro'yxati bo'yicha.
   */
  @Column({ type: 'varchar', length: HIGHLIGHT_CATEGORY_MAX })
  categoryCode: string;

  @Column({ type: 'text' })
  text: string;

  @Column({ type: 'text', nullable: true })
  note: string | null;

  @Column({ type: 'jsonb' })
  locator: HighlightLocator;

  /**
   * Iqtibos **foydalanuvchi uchun** qachon yaratilgani.
   *
   * Nega alohida ustun: `created_at` — serverga yozilgan vaqt va u
   * audit uchun o'zgarmasligi kerak, ilova esa oflaynda bir hafta
   * oldin yaratilgan iqtibosni o'z vaqti bilan ko'rsatadi
   * ("Bugun" / "62-bet · bugun"). DTO dagi `createdAt` aynan shu.
   *
   * **`null` emas**: ilova vaqt yubormasa serverdagi hozirgi vaqt
   * yoziladi. Nullable bo'lsa ro'yxat tartibi `COALESCE` talab
   * qilar va tartib ko'rinadigan sana bilan ajralib ketardi —
   * oflayn navbat bir sekundda yozilgan uchta iqtibosni ilova
   * turli kunlar deb ko'rsatib, tartibi esa yozilish tartibida
   * qolardi.
   *
   * Yong'oq qarori ham shunga qaraydi (§3.26 Q18): juda eski
   * iqtibos (ilk sinxronda kelgan Hive yozuvi) mukofot olmaydi.
   */
  @Column({ type: 'timestamptz' })
  clientCreatedAt: Date;
}
