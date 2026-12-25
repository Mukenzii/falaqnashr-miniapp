import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, Matches } from 'class-validator';

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Hisobot davri (B14–B17). Faqat sana — Toshkent kuni; `to` ham kiradi.
 * Berilmasa har hisobotning o'z standarti (servisda).
 */
export class AnalyticsRangeQueryDto {
  @ApiPropertyOptional({ description: 'Dan (YYYY-MM-DD, Toshkent)', example: '2026-11-01' })
  @IsOptional()
  @Matches(DATE_ONLY, { message: 'from must be YYYY-MM-DD' })
  from?: string;

  @ApiPropertyOptional({
    description: 'Gacha, shu kun ham kiradi (YYYY-MM-DD)',
    example: '2026-11-30',
  })
  @IsOptional()
  @Matches(DATE_ONLY, { message: 'to must be YYYY-MM-DD' })
  to?: string;
}

export const RETENTION_INTERVALS = ['day', 'week', 'month'] as const;
export type RetentionInterval = (typeof RETENTION_INTERVALS)[number];

/** `GET /admin/stats/retention` — kogortalar ro'yxatdan o'tgan kun/hafta/oy bo'yicha. */
export class RetentionQueryDto extends AnalyticsRangeQueryDto {
  @ApiPropertyOptional({ enum: RETENTION_INTERVALS, default: 'week' })
  @IsOptional()
  @IsIn(RETENTION_INTERVALS)
  interval?: RetentionInterval;
}
