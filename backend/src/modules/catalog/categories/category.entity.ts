import { Column, Entity } from 'typeorm';
import { BaseEntity } from '@database/entities/base.entity';
import { LocalizedText } from '@common/localization';

/**
 * Kitob kategoriyasi (yassi ro'yxat). Nom ko'p tilli (JSONB).
 */
@Entity('categories')
export class Category extends BaseEntity {
  @Column({ type: 'jsonb' })
  name: LocalizedText;

  /** Kategoriya ikonkasi (R2 storage — keyingi bosqich). */
  @Column({ type: 'varchar', nullable: true })
  iconUrl: string | null;

  /** Ko'rsatish tartibi (kichik — oldinroq). */
  @Column({ type: 'int', default: 0 })
  sortOrder: number;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  /**
   * Kategoriyadagi nashr qilingan kitoblar soni — bazada saqlanmaydi,
   * so'rovda hisoblanadi. Ustun qilinsa, kitob holati har
   * o'zgarganda uni yangilash kerak bo'lardi va u ertami-kechmi
   * haqiqatdan ajralib ketardi.
   */
  bookCount?: number;
}
