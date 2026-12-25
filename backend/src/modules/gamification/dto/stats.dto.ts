import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsISO8601, IsOptional, Matches } from 'class-validator';
import { StatsPeriod } from '../stats-buckets';

/** Qiymatlar **kichik harfda** — ilova shunday yuboradi (§3.14). */
export const STATS_PERIODS: StatsPeriod[] = ['week', 'month', 'year'];

export class StatsQueryDto {
  @ApiPropertyOptional({ enum: STATS_PERIODS, default: 'week' })
  @IsOptional()
  @IsEnum(STATS_PERIODS)
  period?: StatsPeriod = 'week';

  @ApiPropertyOptional({
    example: '2026-10-14',
    description: 'Oraliqning oxirgi kuni (`dayKey`). Berilmasa — bugun',
  })
  @IsOptional()
  // `@Matches` shaklini, `@IsISO8601({ strict: true })` esa sananing
  // **haqiqiyligini** tekshiradi: faqat shakl tekshirilsa
  // `2026-02-31` o'tib ketar va SQL'dagi `::date` 500 berardi.
  @Matches(/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/, {
    message: 'anchor: `YYYY-MM-DD` ko‘rinishida',
  })
  @IsISO8601({ strict: true })
  anchor?: string;
}

class StatsTotalsDto {
  @ApiProperty() minutes: number;
  @ApiProperty() readingMinutes: number;
  @ApiProperty() listeningMinutes: number;
  @ApiProperty() pages: number;
  @ApiProperty() booksFinished: number;
}

class StatsBucketDto {
  @ApiProperty({ description: 'Kun uchun `YYYY-MM-DD`, oy uchun `YYYY-MM`' }) key: string;
  @ApiProperty({ example: 'Du' }) label: string;
  @ApiProperty({ required: false, description: 'Faqat `week`/`month`' }) minutes?: number;
  @ApiProperty({ required: false, description: 'Faqat `year`' }) avgMinutesPerDay?: number;
  @ApiProperty({ description: 'Ustun rangi shundan — hamma davrda majburiy' }) goalMet: boolean;
}

/** `GET /me/stats` javobi (§3.8). */
export class StatsDto {
  @ApiProperty({ enum: STATS_PERIODS }) period: StatsPeriod;
  @ApiProperty({ example: '2026-10-08' }) from: string;
  @ApiProperty({ example: '2026-10-14' }) to: string;
  @ApiProperty({ description: 'Bugungi maqsad — ustunlardagi chiziq' }) goalMinutes: number;
  @ApiProperty({ type: StatsTotalsDto }) totals: StatsTotalsDto;
  @ApiProperty({ type: StatsBucketDto, isArray: true }) buckets: StatsBucketDto[];
}
