import { Column, Entity, Index } from 'typeorm';
import { BaseEntity } from '@database/entities/base.entity';
import { LocalizedText } from '@common/localization';
import { BannerTarget } from './banner-target.enum';

/**
 * Bosh sahifa promo banneri (mobil karusel). Rasm + sarlavha/subtitle + CTA
 * ("Explore"). Banner kitobga, kolleksiyaga yoki tashqi havolaga olib boradi.
 * Faollik `isActive` va ixtiyoriy `startsAt/endsAt` aksiya oynasi bilan boshqariladi.
 */
@Entity('banners')
@Index(['isActive', 'sortOrder'])
export class Banner extends BaseEntity {
  @Column({ type: 'jsonb' })
  title: LocalizedText;

  @Column({ type: 'jsonb', nullable: true })
  subtitle: LocalizedText | null;

  /** Banner rasmi (R2 storage — alohida yuklash bilan). */
  @Column({ type: 'varchar', nullable: true })
  imageUrl: string | null;

  @Column({ type: 'enum', enum: BannerTarget })
  targetType: BannerTarget;

  /** `targetType=BOOK` bo'lganda — kitob id. */
  @Column({ type: 'uuid', nullable: true })
  targetBookId: string | null;

  /** `targetType=COLLECTION` bo'lganda — kolleksiya id. */
  @Column({ type: 'uuid', nullable: true })
  targetCollectionId: string | null;

  /** `targetType=URL` bo'lganda — tashqi havola. */
  @Column({ type: 'varchar', nullable: true })
  targetUrl: string | null;

  /** Ko'rsatish tartibi (kichik — oldinroq). */
  @Column({ type: 'int', default: 0 })
  sortOrder: number;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  /** Aksiya oynasi (ixtiyoriy). Null — cheklovsiz. */
  @Column({ type: 'timestamptz', nullable: true })
  startsAt: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  endsAt: Date | null;
}
