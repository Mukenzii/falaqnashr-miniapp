import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

/** Bitta mundarija bandi uchun moslik (content.md §7). */
export class ChapterMapRowDto {
  @ApiProperty({ minimum: 0, description: "Mundarijadagi o'rin (0 dan)" })
  @IsInt()
  @Min(0)
  tocIndex: number;

  @ApiProperty({ maxLength: 300 })
  @IsString()
  @MaxLength(300)
  title: string;

  @ApiProperty({ maxLength: 1000, description: 'Mundarijadan nusxa — toza matn parchasi' })
  @IsString()
  @MaxLength(1000)
  anchor: string;

  @ApiPropertyOptional({ nullable: true, minimum: 1, description: 'Bosma bet raqami' })
  @IsOptional()
  @IsInt()
  @Min(1)
  printPage?: number | null;

  @ApiPropertyOptional({ nullable: true, minimum: 0, description: "Mos audio bobning order'i" })
  @IsOptional()
  @IsInt()
  @Min(0)
  audioChapterOrder?: number | null;

  @ApiPropertyOptional({ nullable: true, minimum: 0, description: 'Bob ichidagi soniya' })
  @IsOptional()
  @IsInt()
  @Min(0)
  audioOffsetSec?: number | null;
}

/** Mundarija qancha uzun bo'lsa ham, moslik jadvali shundan oshmaydi. */
const MAX_ROWS = 1000;

export class PutChapterMapDto {
  @ApiProperty({ type: [ChapterMapRowDto], maxItems: MAX_ROWS })
  @IsArray()
  @ArrayMaxSize(MAX_ROWS)
  @ValidateNested({ each: true })
  @Type(() => ChapterMapRowDto)
  rows: ChapterMapRowDto[];
}

/** `GET`/`PUT /admin/books/:id/chapter-map` javobi. */
export class ChapterMapDto {
  @ApiProperty({ type: [ChapterMapRowDto] }) rows: ChapterMapRowDto[];
  @ApiProperty({ description: 'Har saqlashda oshadi' }) version: number;
  @ApiProperty() updatedAt: Date;
}

/** `GET /books/:id/sync-map` nuqtasi (BACKEND_API.md §3.19). */
export class SyncPointDto {
  @ApiProperty({
    description: 'Audio bob raqami, **0 dan** (`/content` dagi `order` bilan bir xil)',
  })
  audioChapter: number;

  @ApiProperty({ description: 'Bob ichidagi soniya' })
  audioSeconds: number;

  @ApiPropertyOptional({ nullable: true, description: 'Mundarijadagi toza-matn parchasi' })
  ebookAnchor: string | null;

  @ApiPropertyOptional({ nullable: true, description: 'Kitobning necha foizi (mundarijadan)' })
  ebookPercent: number | null;

  @ApiPropertyOptional({ nullable: true }) printPage: number | null;
}

export class SyncMapDto {
  @ApiProperty() version: number;
  @ApiProperty({ type: [SyncPointDto] }) points: SyncPointDto[];
}

/** `?format=EBOOK` bobi — mundarija bandi + bosma bet. */
export class EbookChapterItemDto {
  @ApiProperty({ description: 'Mundarijadagi tartib (0 dan)' }) order: number;
  @ApiPropertyOptional({ nullable: true }) title: string | null;
  @ApiPropertyOptional({ nullable: true }) anchor: string | null;
  @ApiPropertyOptional({ nullable: true }) percent: number | null;
  @ApiPropertyOptional({ nullable: true, description: 'Moslik jadvalidan' }) printPage:
    | number
    | null;
}
