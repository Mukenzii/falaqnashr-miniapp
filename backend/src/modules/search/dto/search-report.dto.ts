import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsEnum, IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';

/** Hisobot turi (content.md §10). */
export enum SearchReportType {
  /** Eng ko'p qidirilganlar. */
  POPULAR = 'POPULAR',
  /** Natija bermaganlari — katalogda nima yetishmayotganini aytadi. */
  NO_RESULTS = 'NO_RESULTS',
}

/** Hujjatda aniq uchta qiymat (content.md §10). */
export const REPORT_DAYS = [7, 30, 90] as const;

const MAX_LIMIT = 200;

export class SearchReportQueryDto {
  @ApiPropertyOptional({ enum: SearchReportType, default: SearchReportType.POPULAR })
  @IsOptional()
  @IsEnum(SearchReportType)
  type?: SearchReportType;

  @ApiPropertyOptional({ enum: REPORT_DAYS, default: 7 })
  @IsOptional()
  @Type(() => Number)
  @IsIn(REPORT_DAYS as unknown as number[])
  days?: number;

  @ApiPropertyOptional({ default: 50, maximum: MAX_LIMIT })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_LIMIT)
  limit?: number;
}

/**
 * Hisobot qatori.
 *
 * Faqat agregat: kim qidirgani ko'rsatilmaydi (content.md §10 —
 * shaxsiy ma'lumot).
 */
export class SearchReportItemDto {
  @ApiProperty({ example: 'ruhiyat ilmi kitobi' }) query: string;
  @ApiProperty({ example: 37 }) count: number;
  @ApiProperty({ example: 29, description: 'Unikal foydalanuvchilar (mehmonlar sanalmaydi)' })
  uniqueUsers: number;
  @ApiProperty() lastSearchedAt: Date;
}

export class SearchReportDto {
  @ApiProperty({ type: [SearchReportItemDto] }) items: SearchReportItemDto[];
}
