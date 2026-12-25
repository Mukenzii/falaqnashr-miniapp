import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  OneToOne,
  PrimaryColumn,
  UpdateDateColumn,
} from 'typeorm';
import { LocalizedText } from '@common/localization';
import { Banner } from './banner.entity';
import { BannerAudience, BannerV2Target, BannerVariant } from './banner-v2.enum';

/**
 * Bannerning v2 ma'lumotlari (content.md §5).
 *
 * Alohida jadval, chunki admin panel backenddan oldin deploy qilinadi
 * va v1 `POST/PATCH /banners` tanasiga yangi maydon yubormaydi (§0).
 * Banner o'chsa meta ham o'chadi — mustaqil umri yo'q.
 */
@Entity('banner_v2_meta')
export class BannerV2Meta {
  @PrimaryColumn({ type: 'uuid', name: 'banner_id' })
  bannerId: string;

  @OneToOne(() => Banner, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'banner_id' })
  banner?: Banner;

  @Column({ type: 'varchar', length: 16, default: BannerVariant.IMAGE })
  variant: BannerVariant;

  /** Kartaning ustidagi kichik yozuv — "GOLD · 1 YIL". */
  @Column({ type: 'jsonb', nullable: true })
  eyebrow: LocalizedText | null;

  @Column({ type: 'jsonb', nullable: true })
  ctaLabel: LocalizedText | null;

  /** `#RRGGBB`. */
  @Column({ type: 'varchar', length: 7, nullable: true })
  backgroundColor: string | null;

  @Column({ type: 'varchar', length: 16, default: BannerAudience.ALL })
  audience: BannerAudience;

  @Column({ type: 'varchar', length: 24, nullable: true })
  targetType: BannerV2Target | null;

  @Column({ type: 'uuid', nullable: true, name: 'target_plan_id' })
  targetPlanId: string | null;

  /**
   * Sarlavhani chegirma foizidan hosil qilish.
   *
   * Shu bilan narx o'zgarganda banner eskirmaydi: "20% tejang" matni
   * qo'lda yozilsa, tarif narxi yangilanganda yolg'on bo'lib qolardi.
   */
  @Column({ type: 'boolean', default: false })
  autoTitle: boolean;

  /** Faqat `{percent}` o'rin egasi. `null` — server standarti. */
  @Column({ type: 'jsonb', nullable: true })
  titleTemplate: LocalizedText | null;

  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz', name: 'updated_at' })
  updatedAt: Date;
}
