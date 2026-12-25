import { Column, Entity } from 'typeorm';
import { BaseEntity } from '@database/entities/base.entity';
import { LocalizedText } from '@common/localization';

/**
 * Kolleksiya — tahririyat tomonidan tuzilgan kitoblar to'plami (masalan
 * "Tavsiya etamiz", "Yangi kitoblar"). Kitoblar bog'lanishi Book bosqichida
 * qo'shiladi.
 */
@Entity('collections')
export class Collection extends BaseEntity {
  @Column({ type: 'jsonb' })
  name: LocalizedText;

  @Column({ type: 'jsonb', nullable: true })
  description: LocalizedText | null;

  /** Kolleksiya muqovasi (R2 storage — keyingi bosqich). */
  @Column({ type: 'varchar', nullable: true })
  coverUrl: string | null;

  /** Ko'rsatish tartibi (kichik — oldinroq). */
  @Column({ type: 'int', default: 0 })
  sortOrder: number;

  /** Eksklyuziv promo kolleksiya (masalan "Romance — Exclusive"). */
  @Column({ type: 'boolean', default: false })
  isExclusive: boolean;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;
}
