import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';
import { LocalizedText } from '@common/localization';

/** `GET /me/wrapped?year=` (§3.16). */
export class WrappedQueryDto {
  @ApiPropertyOptional({
    minimum: 2024,
    maximum: 2100,
    description: 'Berilmasa — sozlamadagi joriy yil',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(2024)
  @Max(2100)
  year?: number;
}

export class WrappedDto {
  @ApiProperty({ example: 2026 }) year: number;

  @ApiProperty({ description: 'Oyna ochiq va faollik yetarli bo‘lsa `true`' })
  available: boolean;

  @ApiPropertyOptional({
    example: '2026-12-20',
    description: '`available: false` bo‘lganda — qachondan ochiladi',
  })
  availableFrom?: string;

  @ApiPropertyOptional({
    example: '2027-01-31',
    description: '`available: false` bo‘lganda — qachon yopiladi (yoki yopilgan)',
  })
  availableUntil?: string;

  @ApiPropertyOptional({
    enum: ['WINDOW', 'ACTIVITY'],
    description:
      'Nega ko‘rinmayapti. Faqat ikki qiymat: `WINDOW` — oyna hali ochilmagan, ' +
      'allaqachon yopilgan yoki so‘ralgan yil joriy yil emas; ' +
      '`ACTIVITY` — oyna ochiq, lekin yillik faollik `minActivityMinutes` dan kam. ' +
      '`available: true` bo‘lsa maydon umuman kelmaydi.',
  })
  reason?: string;

  @ApiPropertyOptional({
    type: [String],
    description: 'Yoqilgan kartalar, tartib bilan',
  })
  cards?: string[];

  @ApiPropertyOptional({ nullable: true, example: 8 }) topPercent?: number | null;
  @ApiPropertyOptional({ example: 23 }) booksFinished?: number;
  @ApiPropertyOptional({ example: 4120 }) pages?: number;
  @ApiPropertyOptional({ example: 86 }) hours?: number;

  @ApiPropertyOptional({ type: Object, nullable: true })
  longestBook?: {
    bookId: string;
    title: LocalizedText;
    coverUrl: string | null;
    /** Butun soat; 30 daqiqadan kam bo'lsa `0` — `minutes` ni ishlating. */
    hours: number;
    /** Umumiy daqiqa: soat yetmaganda "45 daqiqa · 4 kun" uchun. */
    minutes: number;
    days: number;
  } | null;

  @ApiPropertyOptional({ type: Object, nullable: true })
  favoriteCategory?: { id: string; name: LocalizedText } | null;

  @ApiPropertyOptional({ example: 41 }) longestStreak?: number;
}

/** `GET /admin/wrapped/status?year=` (§11.1) — yil majburiy. */
export class WrappedYearQueryDto {
  @ApiProperty({ minimum: 2024, maximum: 2100 })
  @Type(() => Number)
  @IsInt()
  @Min(2024)
  @Max(2100)
  year: number;
}

/** `POST /admin/wrapped/recompute` (§11.2). */
export class WrappedRecomputeDto {
  @ApiProperty({ minimum: 2024, maximum: 2100 })
  @IsInt()
  @Min(2024)
  @Max(2100)
  year: number;
}

/** Qayta hisoblash holati (§11.1). */
export class WrappedStatusDto {
  @ApiProperty() year: number;
  @ApiProperty({ enum: ['IDLE', 'QUEUED', 'RUNNING', 'FAILED'] }) state: string;
  @ApiProperty({ nullable: true }) lastRunAt: Date | null;
  @ApiProperty({ nullable: true, description: 'Admin ismi; cron bo‘lsa `null`' })
  lastRunBy: string | null;
  @ApiProperty({ nullable: true }) computedUsers: number | null;
  @ApiProperty({ nullable: true, description: '`minActivityMinutes` dan o‘tganlar' })
  eligibleUsers: number | null;
  @ApiProperty({ nullable: true }) error: string | null;
}
