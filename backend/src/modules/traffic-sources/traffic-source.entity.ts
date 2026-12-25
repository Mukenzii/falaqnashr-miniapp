import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from '@database/entities/base.entity';

/**
 * Trafik manbasi — marketing kampaniyasi havolasi
 * (`commerce-notifications-support.md` §11).
 *
 * Nega katalog kerak: foydalanuvchida faqat **kod** saqlanadi
 * (`users.source_code`), nom va izoh esa shu jadvalda. Shunday
 * qilinganining sababi `users.region_code` bilan bir xil — kampaniya
 * nomi o'zgarishi yoki o'chirilishi mumkin, foydalanuvchining qaydi
 * esa tarix bo'lib qolishi kerak. Shu sababli FK ham yo'q: katalogdan
 * o'chirilgan kampaniyadan kelgan odamlar hisobotda ko'rinishda
 * davom etadi.
 */
@Entity('traffic_sources')
export class TrafficSource extends BaseEntity {
  /**
   * Havoladagi kod: `?manba=<code>`. Faqat kichik harf, raqam va
   * chiziqcha — havola qo'lda ham yozilishi mumkin, registr esa
   * yo'lda o'zgarib ketadi.
   */
  @Index('UQ_traffic_sources_code', { unique: true, where: 'deleted_at IS NULL' })
  @Column({ type: 'varchar', length: 32 })
  code: string;

  /** Adminka ko'rsatadigan nom (ichki, tarjima qilinmaydi). */
  @Column({ type: 'varchar', length: 120 })
  name: string;

  /**
   * Havolaga ulangan promokod (ixtiyoriy) — havolani ochgan
   * foydalanuvchiga ilova shu kodni taklif qiladi. FK emas: kod
   * o'chirilsa ham kampaniya qolishi kerak.
   */
  @Column({ type: 'uuid', name: 'promo_code_id', nullable: true })
  promoCodeId: string | null;

  @Column({ type: 'text', nullable: true })
  note: string | null;

  @Column({ type: 'boolean', name: 'is_active', default: true })
  isActive: boolean;
}
