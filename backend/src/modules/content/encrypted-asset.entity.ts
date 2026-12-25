import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseEntity } from '@database/entities/base.entity';
import { LocalizedText } from '@common/localization';
import { BookEdition } from '@modules/catalog/books/book-edition.entity';
import { AssetKind } from './asset-kind.enum';
import { AssetStatus } from './asset-status.enum';
import { AssetConversionInfo } from './docx/conversion.types';

/**
 * Bitta shifrlangan fayl (kontent yoki preview) va uning kalit-metadatasi.
 *
 * Envelope encryption: fayl tasodifiy DEK (Data-Encryption-Key, AES-256-CTR)
 * bilan shifrlanadi; DEK esa master KEK bilan o'raladi (AES-256-GCM) va shu
 * yerda `wrappedDek`/`wrapIv`/`wrapAuthTag` ko'rinishida saqlanadi. Ochiq DEK
 * hech qachon bazada turmaydi. Har asset o'z DEK'iga ega — bepul preview kaliti
 * pullik kontentni ochmaydi.
 *
 * Audio bir nechta CONTENT asset (bob/qism) sifatida bo'lib yuklanishi mumkin —
 * har bob `order` (0,1,2...) va `title` bilan. E-kitob va PREVIEW bitta asset
 * (order 0). `(editionId, kind, order)` unikal.
 */
@Entity('encrypted_assets')
@Index(['editionId', 'kind', 'order'], { unique: true, where: '"deleted_at" IS NULL' })
export class EncryptedAsset extends BaseEntity {
  @ManyToOne(() => BookEdition, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'editionId' })
  edition: BookEdition;

  @Column({ type: 'uuid' })
  editionId: string;

  @Column({ type: 'enum', enum: AssetKind })
  kind: AssetKind;

  @Column({ type: 'enum', enum: AssetStatus, default: AssetStatus.AWAITING_UPLOAD })
  status: AssetStatus;

  /** Ko'p qismli kontentda tartib (audio boblari); bitta faylда 0. */
  @Column({ type: 'int', default: 0 })
  order: number;

  /** Bob/qism nomi (ko'p bobli audio uchun, ko'p tilli); aks holda null. */
  @Column({ type: 'jsonb', nullable: true })
  title: LocalizedText | null;

  /** Bob davomiyligi, sekund (audio) — yuklanganда avtomat aniqlanadi. */
  @Column({ type: 'int', nullable: true })
  durationSeconds: number | null;

  /** Original MIME turi (mp3, epub, pdf...). */
  @Column({ type: 'varchar', nullable: true })
  mime: string | null;

  /** Fayl hajmi, bayt. */
  @Column({ type: 'bigint', nullable: true })
  sizeBytes: number | null;

  /** Vaqtinchalik xom (shifrlanmagan) yuklash kaliti — shifrlangach o'chiriladi. */
  @Column({ type: 'varchar', nullable: true })
  rawKey: string | null;

  /** Shifrlangan obyekt kaliti R2'da (ommaviy URL emas — maxfiy). */
  @Column({ type: 'varchar', nullable: true })
  r2Key: string | null;

  /** Kontent shifrlash IV/nonce (AES-256-CTR), hex. */
  @Column({ type: 'varchar', nullable: true })
  iv: string | null;

  /** KEK bilan o'ralgan DEK, base64. */
  @Column({ type: 'varchar', nullable: true })
  wrappedDek: string | null;

  /** DEK'ni o'rashda ishlatilgan GCM nonce, base64. */
  @Column({ type: 'varchar', nullable: true })
  wrapIv: string | null;

  /** DEK o'rash GCM auth tag, base64. */
  @Column({ type: 'varchar', nullable: true })
  wrapAuthTag: string | null;

  /** Qaysi KEK versiyasi bilan o'ralgan (rotatsiya uchun). */
  @Column({ type: 'varchar', nullable: true })
  kekId: string | null;

  /**
   * Preview uchun: `true` bo'lsa namuna endi bepul emas — kaliti faqat litsenziya
   * bilan beriladi (free → paid "flip", ciphertext qayta shifrlanmaydi).
   */
  @Column({ type: 'boolean', default: false })
  previewLocked: boolean;

  /** Qayta ishlash xatosi (status FAILED bo'lganda). */
  @Column({ type: 'text', nullable: true })
  processingError: string | null;

  /**
   * Word (DOC/DOCX) dan yuklangan bo'lsa — avtomat EPUB konvertatsiya natijasi
   * (asl MIME/hajm, boblar soni, tanilmagan uslublar). Aks holda null.
   */
  @Column({ type: 'jsonb', nullable: true })
  conversion: AssetConversionInfo | null;
}
