import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsISO8601,
  IsOptional,
  IsUrl,
  IsUUID,
  Min,
  ValidateNested,
} from 'class-validator';
import { LocalizedTextDto } from '@common/localization';
import { BannerTarget } from '../banner-target.enum';

/** Banner yaratish (admin). Target maydonlari xizmatda `targetType`ga mos tekshiriladi. */
export class CreateBannerDto {
  @ApiProperty({ type: LocalizedTextDto })
  @ValidateNested()
  @Type(() => LocalizedTextDto)
  title: LocalizedTextDto;

  @ApiPropertyOptional({ type: LocalizedTextDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => LocalizedTextDto)
  subtitle?: LocalizedTextDto;

  @ApiProperty({ enum: BannerTarget })
  @IsEnum(BannerTarget)
  targetType: BannerTarget;

  @ApiPropertyOptional({ description: 'targetType=BOOK uchun kitob id' })
  @IsOptional()
  @IsUUID()
  targetBookId?: string;

  @ApiPropertyOptional({ description: 'targetType=COLLECTION uchun kolleksiya id' })
  @IsOptional()
  @IsUUID()
  targetCollectionId?: string;

  @ApiPropertyOptional({ description: 'targetType=URL uchun havola' })
  @IsOptional()
  @IsUrl()
  targetUrl?: string;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  sortOrder?: number;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional({ description: 'Aksiya boshlanishi (ISO)' })
  @IsOptional()
  @IsISO8601()
  startsAt?: string;

  @ApiPropertyOptional({ description: 'Aksiya tugashi (ISO)' })
  @IsOptional()
  @IsISO8601()
  endsAt?: string;
}
