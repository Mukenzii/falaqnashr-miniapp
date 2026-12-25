import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, Max, Min } from 'class-validator';
import { AnalyticsRangeQueryDto } from './analytics-query.dto';

export enum TopReadersBy {
  /** O'qish/tinglash daqiqalari (standart). */
  MINUTES = 'minutes',
  /** Tugatilgan kitoblar. */
  BOOKS = 'books',
  /** Faol kunlar (o'qigan kunlar soni). */
  DAYS = 'days',
}

/** `GET /admin/stats/top-readers` (B18). */
export class TopReadersQueryDto extends AnalyticsRangeQueryDto {
  @ApiPropertyOptional({ enum: TopReadersBy, default: TopReadersBy.MINUTES })
  @IsOptional()
  @IsEnum(TopReadersBy)
  by: TopReadersBy = TopReadersBy.MINUTES;

  @ApiPropertyOptional({ default: 20, minimum: 1, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 20;
}

/** `GET /admin/users/:userId/activity` (B18). */
export class UserActivityQueryDto {
  @ApiPropertyOptional({
    description: 'Grafik uchun oxirgi necha kun',
    default: 30,
    minimum: 7,
    maximum: 180,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(7)
  @Max(180)
  days = 30;
}
