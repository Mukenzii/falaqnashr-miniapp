import { Column, Entity } from 'typeorm';
import { BaseEntity } from '@database/entities/base.entity';
import { LocalizedText } from '@common/localization';

/**
 * Turkum (series) — ketma-ket o'qiladigan kitoblar to'plami, masalan
 * "Binafsha shu'lasi" (content.md §8).
 *
 * Kolleksiyadan farqi: kolleksiya — tahririyat tanlovi ("Tavsiya etamiz"),
 * turkum esa muallifning o'zi belgilagan **tartibli** qator. Shuning uchun
 * kitobning turkumdagi raqami (`seriesIndex`) bor va u turkum ichida
 * takrorlanmaydi.
 */
@Entity('series')
export class Series extends BaseEntity {
  @Column({ type: 'jsonb' })
  name: LocalizedText;

  @Column({ type: 'jsonb', nullable: true })
  description: LocalizedText | null;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  /**
   * Turkumdagi kitoblar soni — bazada saqlanmaydi, so'rovda hisoblanadi.
   *
   * Ustun qilinsa, kitob v2 meta'si har o'zgarganda ikkita jadvalni
   * birga yangilash kerak bo'lardi va ular ertami-kechmi ajralib ketardi.
   */
  bookCount?: number;
}
