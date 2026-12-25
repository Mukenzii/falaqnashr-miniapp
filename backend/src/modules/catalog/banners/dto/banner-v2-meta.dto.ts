import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsObject,
  IsOptional,
  IsUUID,
  Matches,
  ValidateNested,
} from 'class-validator';
import { LocalizedText, LocalizedTextMax } from '@common/localization';
import { BannerAudience, BannerV2Target, BannerVariant } from '../banner-v2.enum';

const EYEBROW_MAX = 24;
const CTA_MAX = 16;
const TEMPLATE_MAX = 60;

/**
 * `#RRGGBB` — admin katta harf bilan yuboradi (content.md §1).
 *
 * Eslatma: ko'p tilli maydonlarda `@ValidateNested()` **shart** —
 * usiz class-validator ichki obyektga umuman tushmaydi va
 * `LocalizedTextMax` qo'ygan uzunlik cheklovlari ishlamay qoladi
 * (`@Type()` baribir ishlagani uchun kod to'g'ridek ko'rinadi).
 */
const HEX_COLOR = /^#[0-9A-Fa-f]{6}$/;

export class PutBannerV2MetaDto {
  @ApiProperty({ enum: BannerVariant })
  @IsEnum(BannerVariant)
  variant: BannerVariant;

  @ApiPropertyOptional({ type: LocalizedTextMax(EYEBROW_MAX), nullable: true })
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => LocalizedTextMax(EYEBROW_MAX))
  eyebrow?: LocalizedText | null;

  @ApiPropertyOptional({ type: LocalizedTextMax(CTA_MAX), nullable: true })
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => LocalizedTextMax(CTA_MAX))
  ctaLabel?: LocalizedText | null;

  @ApiPropertyOptional({ nullable: true, example: '#13264F' })
  @IsOptional()
  @Matches(HEX_COLOR)
  backgroundColor?: string | null;

  @ApiProperty({ enum: BannerAudience })
  @IsEnum(BannerAudience)
  audience: BannerAudience;

  @ApiPropertyOptional({ enum: BannerV2Target, nullable: true })
  @IsOptional()
  @IsEnum(BannerV2Target)
  targetType?: BannerV2Target | null;

  @ApiPropertyOptional({ nullable: true, format: 'uuid' })
  @IsOptional()
  @IsUUID()
  targetPlanId?: string | null;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  autoTitle?: boolean;

  @ApiPropertyOptional({
    type: LocalizedTextMax(TEMPLATE_MAX),
    nullable: true,
    description: "Faqat `{percent}` o'rin egasi; `null` — server standarti",
  })
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => LocalizedTextMax(TEMPLATE_MAX))
  titleTemplate?: LocalizedText | null;
}

/** `GET`/`PUT /admin/banners/:id/v2-meta` javobi. */
export class BannerV2MetaDto {
  @ApiProperty() bannerId: string;
  @ApiProperty({ enum: BannerVariant }) variant: BannerVariant;
  @ApiProperty({ type: Object, nullable: true }) eyebrow: LocalizedText | null;
  @ApiProperty({ type: Object, nullable: true }) ctaLabel: LocalizedText | null;
  @ApiProperty({ nullable: true }) backgroundColor: string | null;
  @ApiProperty({ enum: BannerAudience }) audience: BannerAudience;
  @ApiProperty({ enum: BannerV2Target, nullable: true }) targetType: BannerV2Target | null;
  @ApiProperty({ nullable: true }) targetPlanId: string | null;
  @ApiProperty() autoTitle: boolean;
  @ApiProperty({ type: Object, nullable: true }) titleTemplate: LocalizedText | null;
  @ApiProperty() updatedAt: Date;
}
