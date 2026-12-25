import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { PaginationDto } from '@common/dto/pagination.dto';
import { parseQueryBool } from '@common/dto/query-bool';
import {
  HIGHLIGHT_CATEGORY_MAX,
  HIGHLIGHT_CLIENT_ID_MAX,
  HIGHLIGHT_NOTE_MAX,
  HIGHLIGHT_TEXT_MAX,
  Highlight,
  HighlightLocator,
} from '../highlight.entity';

/** Blok/siljish qiymatlarining yuqori chegarasi (xatcho'plar bilan bir xil). */
const MAX_POSITION = 2_000_000_000;

export class HighlightLocatorDto {
  @ApiProperty({ description: 'Matn blokining tartib raqami', example: 41 })
  @IsInt()
  @Min(0)
  @Max(MAX_POSITION)
  blockStart: number;

  @ApiProperty({ description: 'Blok ichidagi belgi siljishi', example: 0 })
  @IsInt()
  @Min(0)
  @Max(MAX_POSITION)
  offStart: number;

  @ApiProperty({ description: 'Tugash bloki', example: 41 })
  @IsInt()
  @Min(0)
  @Max(MAX_POSITION)
  blockEnd: number;

  @ApiProperty({ description: 'Tugash siljishi', example: 74 })
  @IsInt()
  @Min(0)
  @Max(MAX_POSITION)
  offEnd: number;

  @ApiPropertyOptional({
    description: "Kitob foizi 0–100 — blok raqamlari siljisa zaxira o'rin",
    example: 3.8,
  })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  percent?: number;

  @ApiPropertyOptional({ description: 'Bob raqami, 0 dan', example: 1 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_POSITION)
  chapterIndex?: number;

  @ApiPropertyOptional({ description: 'Bosma sahifa raqami', example: 12 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_POSITION)
  printPage?: number;
}

export class CreateHighlightDto {
  @ApiPropertyOptional({
    maxLength: HIGHLIGHT_CLIENT_ID_MAX,
    description:
      'Ilovaning lokal kaliti. Bir xil `clientId` bilan qayta yuborilsa ' +
      "yangi iqtibos yaratilmaydi — mavjudi yangilanadi (o'chirilgani tiklanadi) " +
      "va yong'oq qayta berilmaydi. UUID shart emas",
  })
  @IsOptional()
  @IsString()
  // Bo'sh satr **rad etiladi**: u `NULL` emas, ya'ni qisman unikal
  // indeksga tushadi va har safar `""` yuborgan ilova bitta
  // qatorni qayta-qayta yangilab, hamma iqtibosini bittaga
  // aylantirib yuborardi.
  @MinLength(1)
  @MaxLength(HIGHLIGHT_CLIENT_ID_MAX)
  clientId?: string;

  @ApiProperty({
    maxLength: HIGHLIGHT_CATEGORY_MAX,
    description:
      '`quoteCategories` dagi kod (`IMPORTANT`, `IDEA`, …). Arxivdagi kod ham qabul qilinadi',
    example: 'IMPORTANT',
  })
  @IsString()
  @MinLength(1)
  @MaxLength(HIGHLIGHT_CATEGORY_MAX)
  categoryCode: string;

  @ApiProperty({ maxLength: HIGHLIGHT_TEXT_MAX, description: 'Belgilangan matn' })
  @IsString()
  @MinLength(1)
  @MaxLength(HIGHLIGHT_TEXT_MAX)
  text: string;

  @ApiPropertyOptional({ maxLength: HIGHLIGHT_NOTE_MAX, description: 'Foydalanuvchi izohi' })
  @IsOptional()
  @IsString()
  @MaxLength(HIGHLIGHT_NOTE_MAX)
  note?: string;

  @ApiProperty({ type: HighlightLocatorDto })
  // `@IsObject()` shart: `@ValidateNested()` yolg'iz o'zi massivni
  // o'tkazib yuboradi (bo'sh massiv shartsiz o'tadi).
  @IsObject()
  @ValidateNested()
  @Type(() => HighlightLocatorDto)
  locator: HighlightLocatorDto;

  @ApiPropertyOptional({ format: 'uuid', description: 'Qaysi nashrda belgilandi' })
  @IsOptional()
  @IsUUID()
  editionId?: string;

  @ApiPropertyOptional({
    description:
      'Ilovadagi yaratilish vaqti (ISO). Oflaynda yaratilgan iqtibos uchun — ' +
      "javobdagi `createdAt` shu bo'ladi",
    example: '2026-10-14T20:10:00+05:00',
  })
  @IsOptional()
  @IsDateString()
  createdAt?: string;
}

/**
 * Tahrirlash (§3.26).
 *
 * `PartialType(CreateHighlightDto)` **emas**: tahrirda faqat turkum
 * va izoh o'zgaradi. Matn va `locator` ni o'zgartirishga ruxsat
 * berilsa, bir marta berilgan yong'oqni boshqa matnga ko'chirib
 * olish mumkin bo'lardi.
 */
export class UpdateHighlightDto {
  @ApiPropertyOptional({ maxLength: HIGHLIGHT_CATEGORY_MAX, example: 'FAVORITE' })
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(HIGHLIGHT_CATEGORY_MAX)
  categoryCode?: string;

  @ApiPropertyOptional({
    maxLength: HIGHLIGHT_NOTE_MAX,
    nullable: true,
    description: "Izoh. `null` yuborilsa — o'chiriladi",
  })
  @IsOptional()
  @IsString()
  @MaxLength(HIGHLIGHT_NOTE_MAX)
  note?: string | null;
}

export class BookHighlightsQueryDto {
  @ApiPropertyOptional({ description: 'Turkum kodi bo‘yicha filtr', example: 'IMPORTANT' })
  @IsOptional()
  @IsString()
  @MaxLength(HIGHLIGHT_CATEGORY_MAX)
  category?: string;

  @ApiPropertyOptional({ description: 'Faqat izohi borlari ("Izohli · 1" tabi)' })
  @IsOptional()
  // **`obj[key]`, `value` emas** — sababi `parseQueryBool` da.
  @Transform(({ obj, key }) => parseQueryBool(obj[key]))
  @IsBoolean()
  hasNote?: boolean;

  @ApiPropertyOptional({
    description:
      "Shu vaqtdan keyin o'zgarganlar (ISO). Berilsa **o'chirilganlar ham** " +
      "qaytadi (`deletedAt` bilan) — ilova nusxasini o'chirishi uchun",
    example: '2026-11-01T00:00:00Z',
  })
  @IsOptional()
  @IsDateString()
  updatedSince?: string;
}

export class MyHighlightsQueryDto extends PaginationDto {
  @ApiPropertyOptional({ description: 'Turkum kodi bo‘yicha filtr' })
  @IsOptional()
  @IsString()
  @MaxLength(HIGHLIGHT_CATEGORY_MAX)
  category?: string;

  @ApiPropertyOptional({ description: 'Faqat izohi borlari' })
  @IsOptional()
  @Transform(({ obj, key }) => parseQueryBool(obj[key]))
  @IsBoolean()
  hasNote?: boolean;
}

export class HighlightDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ nullable: true })
  clientId: string | null;

  @ApiProperty({ format: 'uuid' })
  bookId: string;

  @ApiProperty({ format: 'uuid', nullable: true })
  editionId: string | null;

  @ApiProperty({ example: 'IMPORTANT' })
  categoryCode: string;

  @ApiProperty()
  text: string;

  @ApiProperty({ nullable: true })
  note: string | null;

  @ApiProperty({ type: HighlightLocatorDto })
  locator: HighlightLocator;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;

  @ApiProperty({
    nullable: true,
    description: "O'chirilgan vaqt — faqat `?updatedSince=` so'rovida to'ladi",
  })
  deletedAt: Date | null;

  static from(row: Highlight): HighlightDto {
    return {
      id: row.id,
      clientId: row.clientId,
      bookId: row.bookId,
      editionId: row.editionId,
      categoryCode: row.categoryCode,
      text: row.text,
      note: row.note,
      locator: row.locator,
      // Ilovadagi vaqt ustun: oflaynda bir hafta oldin yaratilgan
      // iqtibos ro'yxatda "bugun" bo'lib chiqmasligi kerak.
      createdAt: row.clientCreatedAt ?? row.createdAt,
      updatedAt: row.updatedAt,
      deletedAt: row.deletedAt ?? null,
    };
  }
}

/** `POST` javobi: to'liq DTO + mukofot (§3.26). */
export class CreatedHighlightDto extends HighlightDto {
  @ApiProperty({ description: "Berilgan yong'oq (0 — chegara, qisqa matn yoki eski iqtibos)" })
  acornsAwarded: number;

  @ApiProperty({ type: Object, isArray: true, description: 'Ochilgan nishon va boshqa hodisalar' })
  celebrations: unknown[];
}
