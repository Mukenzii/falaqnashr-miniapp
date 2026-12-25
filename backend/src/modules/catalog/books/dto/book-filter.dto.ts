import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, IsUUID, Max, Min } from 'class-validator';
import { PaginationDto } from '@common/dto';
import { BookFormat } from '../book-format.enum';
import { BookAccessType } from '../book-access-type.enum';
import { BookSort, normalizeBookSort } from '../book-sort.enum';

/** 100 soat — undan uzun audiokitob bo'lmaydi, chegara esa xato qiymatni ushlaydi. */
export const MAX_DURATION_SECONDS = 360_000;

/** Kitoblar ro'yxati uchun faset filtrlari (PaginationDto + qidiruv ustiga). */
export class BookFilterDto extends PaginationDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  categoryId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  authorId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  collectionId?: string;

  @ApiPropertyOptional({ enum: BookFormat })
  @IsOptional()
  @IsEnum(BookFormat)
  format?: BookFormat;

  @ApiPropertyOptional({ enum: BookAccessType, description: "Kirish modeli bo'yicha filtr" })
  @IsOptional()
  @IsEnum(BookAccessType)
  accessType?: BookAccessType;

  @ApiPropertyOptional({
    enum: BookSort,
    description:
      "Saralash. Berilmasa standart tartib (`sortOrder` ↑) — adminka ro'yxati " +
      'ham shu endpointdan, shuning uchun standart tegilmaydi. ' +
      '`new` — `newest` ning eski nomi, qabul qilinadi',
  })
  @IsOptional()
  // `@Transform` `@IsEnum` dan oldin ishlaydi (`ValidationPipe`
  // avval `plainToInstance`, keyin validatsiya qiladi), ya'ni
  // alias oq ro'yxatga kanonik shaklda yetib boradi.
  @Transform(({ value }) => normalizeBookSort(value))
  @IsEnum(BookSort)
  sort?: BookSort;

  @ApiPropertyOptional({
    description:
      'Audio davomiyligi shu soniyadan oshmasin ("1 soatgacha" = 3600). ' +
      'Audio nashri yo‘q kitob tushib qoladi',
    minimum: 1,
    example: 3600,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_DURATION_SECONDS)
  maxDurationSeconds?: number;
}
