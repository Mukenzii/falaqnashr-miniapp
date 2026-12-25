import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEnum, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { PaginationDto } from '@common/dto';
import { LocalizedText } from '@common/localization';
import { BookDto } from '@modules/catalog/books/dto/book.dto';
import { MatchField } from '../match-highlight';

/** `GET /search?type=` (BACKEND_API.md §3.22). */
export enum SearchType {
  ALL = 'all',
  EBOOK = 'ebook',
  AUDIO = 'audio',
  AUTHORS = 'authors',
}

/** Juda uzun so'rov keraksiz — ilovadagi qidiruv maydoni ham cheklangan. */
const MAX_QUERY = 200;

export class SearchQueryDto extends PaginationDto {
  /**
   * Bo'sh so'rov rad etiladi: shartsiz o'tkazilsa, qidiruv sharti
   * umuman qo'shilmay, **butun katalog** "natija" bo'lib qaytardi.
   * Bo'sh qidiruv ekrani `GET /search/suggestions` ni chaqiradi.
   */
  @ApiProperty({ maxLength: MAX_QUERY, example: 'Binaf' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(MAX_QUERY)
  q: string;

  @ApiPropertyOptional({ enum: SearchType, default: SearchType.ALL })
  @IsOptional()
  @IsEnum(SearchType)
  type?: SearchType;
}

export class SuggestionsQueryDto {
  @ApiPropertyOptional({ maxLength: MAX_QUERY })
  @IsOptional()
  @IsString()
  @MaxLength(MAX_QUERY)
  q?: string;
}

export class SearchCountsDto {
  @ApiProperty() all: number;
  @ApiProperty() ebook: number;
  @ApiProperty() audio: number;
  @ApiProperty() authors: number;
}

/** Qidiruv natijasidagi muallif kartasi. */
export class SearchAuthorDto {
  @ApiProperty() id: string;
  @ApiProperty({ type: Object }) name: LocalizedText;
  @ApiProperty({ description: "Ism bosh harflari — avatar o'rniga", example: 'UM' })
  initials: string;
  @ApiProperty() bookCount: number;
  @ApiPropertyOptional({
    type: String,
    nullable: true,
    description: "Muallif rasmi. `null` bo'lsa ilova `initials` ni chizadi",
  })
  photoUrl: string | null;
  @ApiPropertyOptional({ nullable: true, description: 'Muallifning eng katta turkumi' })
  series: { name: LocalizedText; bookCount: number } | null;
}

export class SearchMatchDto {
  @ApiProperty({ enum: MatchField }) field: MatchField;
  @ApiPropertyOptional({
    type: String,
    nullable: true,
    description: 'Tavsifdagi moslik parchasi — **satr** (obyekt emas)',
  })
  snippet: string | null;
  @ApiProperty({ description: '`[[boshi, oxiri]]`' })
  ranges: Array<[number, number]>;
}

export class SearchBookDto {
  @ApiProperty({ type: BookDto }) book: BookDto;
  @ApiPropertyOptional({ type: SearchMatchDto, nullable: true }) match: SearchMatchDto | null;
}

/** `GET /search/suggestions` elementi. */
export class SuggestionDto {
  @ApiProperty({ enum: ['QUERY', 'CATEGORY'] }) type: 'QUERY' | 'CATEGORY';
  @ApiPropertyOptional({ nullable: true, description: 'CATEGORY da — kategoriya id' })
  id?: string | null;
  @ApiProperty({ type: Object }) label: LocalizedText;
}

/** `GET /search` javobi (BACKEND_API.md §3.22). */
export class SearchResponseDto {
  @ApiProperty({ type: SearchCountsDto }) counts: SearchCountsDto;
  @ApiProperty({ type: [SearchAuthorDto] }) authors: SearchAuthorDto[];
  @ApiProperty({
    type: [SearchBookDto],
    description: "`{ items, meta }` — `meta` odatdagi sahifalash ma'lumoti",
  })
  books: { items: SearchBookDto[]; meta: Record<string, unknown> };
}

/** `GET /search/suggestions` javobi — hujjatda obyekt, massiv emas. */
export class SuggestionsResponseDto {
  @ApiProperty({ type: [SuggestionDto] }) suggestions: SuggestionDto[];
}
