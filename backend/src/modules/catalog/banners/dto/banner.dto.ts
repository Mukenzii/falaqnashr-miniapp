import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { BaseResponseDto } from '@common/swagger';
import { LocalizedTextDto } from '@common/localization';
import { BannerTarget } from '../banner-target.enum';
import { BannerAudience, BannerV2Target, BannerVariant } from '../banner-v2.enum';

/** Banner javobi (Swagger hujjati). `title`/`subtitle` — to'liq LocalizedText. */
export class BannerDto extends BaseResponseDto {
  @ApiProperty({ type: LocalizedTextDto })
  title: LocalizedTextDto;

  @ApiPropertyOptional({ type: LocalizedTextDto, nullable: true })
  subtitle: LocalizedTextDto | null;

  @ApiPropertyOptional({ nullable: true })
  imageUrl: string | null;

  @ApiProperty({
    enum: [...Object.values(BannerTarget), ...Object.values(BannerV2Target)],
    description:
      'v2 meta maqsad bergan bo‘lsa — o‘sha, aks holda v1 niki. ' +
      'Eski ilova noma’lum qiymatni e’tiborsiz qoldiradi (banner bosilmaydi).',
  })
  targetType: BannerTarget | BannerV2Target;

  @ApiPropertyOptional({ nullable: true })
  targetBookId: string | null;

  @ApiPropertyOptional({ nullable: true })
  targetCollectionId: string | null;

  @ApiPropertyOptional({ nullable: true })
  targetUrl: string | null;

  @ApiProperty({ example: 0 })
  sortOrder: number;

  @ApiProperty({ example: true })
  isActive: boolean;

  @ApiPropertyOptional({ nullable: true })
  startsAt: Date | null;

  @ApiPropertyOptional({ nullable: true })
  endsAt: Date | null;

  // ── v2 maydonlari (content.md §5) ───────────────────────────────
  // Ommaviy `GET /banners` ularni har doim qaytaradi: meta saqlanmagan
  // bannerda standart qiymat bilan, shunda javob shakli bir xil
  // bo'ladi. `autoTitle`/`titleTemplate` bu yerda yo'q — ular faqat
  // adminnikida (`BannerV2MetaDto`).

  @ApiProperty({ enum: BannerVariant })
  variant: BannerVariant;

  @ApiPropertyOptional({ type: LocalizedTextDto, nullable: true, description: '"GOLD · 1 YIL"' })
  eyebrow: LocalizedTextDto | null;

  @ApiPropertyOptional({ type: LocalizedTextDto, nullable: true })
  ctaLabel: LocalizedTextDto | null;

  @ApiPropertyOptional({ nullable: true, example: '#13264F' })
  backgroundColor: string | null;

  @ApiProperty({ enum: BannerAudience, description: 'Server shu bo‘yicha filtrlab bergan' })
  audience: BannerAudience;

  @ApiPropertyOptional({ nullable: true, description: '`targetType=PLAN` da — tarif id' })
  targetPlanId: string | null;
}
