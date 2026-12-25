import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  ArrayUnique,
  IsArray,
  IsEnum,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsUUID,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { LocalizedText, LocalizedTextMax } from '@common/localization';
import { SubscriptionTier } from '@modules/subscriptions/subscription-tier.enum';
import { EditionAvailability } from '../edition-availability.enum';

/** Kitob tili — ilova shu ro'yxatdan nom chizadi (content.md §6). */
export const BOOK_LANGUAGES = ['uz', 'uz-Cyrl', 'ru', 'en', 'ar', 'tr'] as const;

const PUBLISHER_LINE_MAX = 80;
const SIMILAR_BOOKS_MAX = 12;
const READING_MINUTES_MAX = 20000;

class EbookMetaDto {
  @ApiProperty({ enum: EditionAvailability })
  @IsEnum(EditionAvailability)
  status: EditionAvailability;

  @ApiPropertyOptional({ nullable: true, minimum: 1, maximum: READING_MINUTES_MAX })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(READING_MINUTES_MAX)
  estimatedReadingMinutes?: number | null;
}

class AudioMetaDto {
  @ApiProperty({ enum: EditionAvailability })
  @IsEnum(EditionAvailability)
  status: EditionAvailability;
}

class EditionsMetaDto {
  @ApiProperty({ type: EbookMetaDto })
  @IsObject()
  @ValidateNested()
  @Type(() => EbookMetaDto)
  EBOOK: EbookMetaDto;

  @ApiProperty({ type: AudioMetaDto })
  @IsObject()
  @ValidateNested()
  @Type(() => AudioMetaDto)
  AUDIO: AudioMetaDto;
}

/**
 * `PUT /admin/books/:id/v2-meta` tanasi — **butun obyekt almashadi**
 * (content.md §1), shuning uchun qisman yuborish yo'q.
 */
export class PutBookV2MetaDto {
  @ApiProperty({ enum: BOOK_LANGUAGES })
  @IsIn(BOOK_LANGUAGES as unknown as string[])
  language: string;

  @ApiPropertyOptional({ type: LocalizedTextMax(PUBLISHER_LINE_MAX), nullable: true })
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => LocalizedTextMax(PUBLISHER_LINE_MAX))
  publisherLine?: LocalizedText | null;

  @ApiProperty({ enum: SubscriptionTier, isArray: true, example: ['SILVER', 'GOLD'] })
  @IsArray()
  @ArrayNotEmpty()
  @ArrayUnique()
  @IsEnum(SubscriptionTier, { each: true })
  includedInTiers: SubscriptionTier[];

  @ApiProperty({ type: EditionsMetaDto })
  @IsObject()
  @ValidateNested()
  @Type(() => EditionsMetaDto)
  editions: EditionsMetaDto;

  @ApiPropertyOptional({ nullable: true, format: 'uuid' })
  @IsOptional()
  @IsUUID()
  seriesId?: string | null;

  @ApiPropertyOptional({ nullable: true, minimum: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  seriesIndex?: number | null;

  @ApiProperty({ type: [String], format: 'uuid', maxItems: SIMILAR_BOOKS_MAX })
  @IsArray()
  @ArrayMaxSize(SIMILAR_BOOKS_MAX)
  @ArrayUnique()
  @IsUUID('4', { each: true })
  similarBookIds: string[];
}

/** `GET`/`PUT` javobi (content.md §6). */
export class BookV2MetaDto {
  @ApiProperty() bookId: string;
  @ApiProperty({ enum: BOOK_LANGUAGES }) language: string;
  @ApiProperty({ type: Object, nullable: true }) publisherLine: LocalizedText | null;
  @ApiProperty({ enum: SubscriptionTier, isArray: true }) includedInTiers: SubscriptionTier[];
  @ApiProperty({ type: EditionsMetaDto }) editions: EditionsMetaDto;
  @ApiProperty({ nullable: true }) seriesId: string | null;
  @ApiProperty({ nullable: true }) seriesIndex: number | null;
  @ApiProperty({ type: [String] }) similarBookIds: string[];
  @ApiProperty() updatedAt: Date;
}
