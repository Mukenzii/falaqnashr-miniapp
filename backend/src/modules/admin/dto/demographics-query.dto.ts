import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsISO8601, IsOptional, IsString, MaxLength } from 'class-validator';

/** `GET /admin/stats/demographics` (B12). */
export class DemographicsQueryDto {
  @ApiPropertyOptional({ description: "Ro'yxatdan o'tgan sana, dan (ISO)", example: '2026-12-01' })
  @IsOptional()
  @IsISO8601()
  from?: string;

  @ApiPropertyOptional({
    description: "Ro'yxatdan o'tgan sana, gacha (ISO)",
    example: '2026-12-31',
  })
  @IsOptional()
  @IsISO8601()
  to?: string;

  @ApiPropertyOptional({
    description: 'Kampaniya kodi (`users.source_code`); `none` — havolasiz kelganlar',
    example: 'instagram-dekabr',
  })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  source?: string;
}
