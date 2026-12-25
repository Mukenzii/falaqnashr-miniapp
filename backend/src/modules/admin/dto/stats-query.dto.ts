import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsISO8601, IsOptional, Max, Min, IsIn, Matches } from 'class-validator';

/** Trend metrikasi. */
export enum StatsMetric {
  REVENUE = 'revenue',
  SIGNUPS = 'signups',
  SUBSCRIPTIONS = 'subscriptions',
}

/** Time-series qadami — `date_trunc` uchun (faqat whitelist). */
export enum StatsInterval {
  DAY = 'day',
  MONTH = 'month',
}

/** Top kitoblar saralash mezoni. */
export enum TopBooksBy {
  /** O'quvchilar soni, teng bo'lsa daqiqalar (standart, B19). */
  ENGAGEMENT = 'engagement',
  /** O'qish/tinglash daqiqalari. */
  MINUTES = 'minutes',
  /** Tugatganlar. */
  COMPLETIONS = 'completions',
  SALES = 'sales',
  RATING = 'rating',
  /** Eski nom — `engagement` bilan bir xil (o'quvchilar). */
  READS = 'reads',
}

/** Kategoriyada reyting yo'q. */
export const TOP_CATEGORIES_BY = Object.values(TopBooksBy).filter((by) => by !== TopBooksBy.RATING);

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/** Top hisobotlar davri (B19): Toshkent kunlari, `to` ham kiradi; berilmasa — butun davr. */
class TopRangeDto {
  @ApiPropertyOptional({ description: 'Dan (YYYY-MM-DD)', example: '2026-11-01' })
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

/** `GET /admin/stats/timeseries` query. */
export class TimeseriesQueryDto {
  @ApiPropertyOptional({ enum: StatsMetric, default: StatsMetric.REVENUE })
  @IsOptional()
  @IsEnum(StatsMetric)
  metric: StatsMetric = StatsMetric.REVENUE;

  @ApiPropertyOptional({ enum: StatsInterval, default: StatsInterval.DAY })
  @IsOptional()
  @IsEnum(StatsInterval)
  interval: StatsInterval = StatsInterval.DAY;

  @ApiPropertyOptional({ description: 'Boshlanish sanasi (ISO)', example: '2026-01-01' })
  @IsOptional()
  @IsISO8601()
  from?: string;

  @ApiPropertyOptional({ description: 'Tugash sanasi (ISO)', example: '2026-06-30' })
  @IsOptional()
  @IsISO8601()
  to?: string;
}

/** `GET /admin/stats/top-books` query. */
export class TopBooksQueryDto extends TopRangeDto {
  @ApiPropertyOptional({ enum: TopBooksBy, default: TopBooksBy.ENGAGEMENT })
  @IsOptional()
  @IsEnum(TopBooksBy)
  by: TopBooksBy = TopBooksBy.ENGAGEMENT;

  @ApiPropertyOptional({ default: 10, minimum: 1, maximum: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit = 10;
}

/** `GET /admin/stats/top-categories` query. */
export class TopCategoriesQueryDto extends TopRangeDto {
  @ApiPropertyOptional({ enum: TOP_CATEGORIES_BY, default: TopBooksBy.ENGAGEMENT })
  @IsOptional()
  @IsIn(TOP_CATEGORIES_BY)
  by: TopBooksBy = TopBooksBy.ENGAGEMENT;

  @ApiPropertyOptional({ default: 10, minimum: 1, maximum: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit = 10;
}
