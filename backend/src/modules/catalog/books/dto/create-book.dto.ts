import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsISO8601,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { LocalizedTextDto } from '@common/localization';
import { BookEditionInputDto } from './book-edition-input.dto';
import { BookStatus } from '../book-status.enum';
import { BookAccessType } from '../book-access-type.enum';

export class CreateBookDto {
  @ApiProperty({ type: LocalizedTextDto })
  @ValidateNested()
  @Type(() => LocalizedTextDto)
  title: LocalizedTextDto;

  @ApiProperty({ type: LocalizedTextDto, description: 'Kitob tavsifi (majburiy)' })
  @ValidateNested()
  @Type(() => LocalizedTextDto)
  description: LocalizedTextDto;

  @ApiPropertyOptional({ example: 'https://cdn.falaq.uz/books/otkan-kunlar.jpg' })
  @IsOptional()
  @IsString()
  coverUrl?: string;

  @ApiPropertyOptional({
    enum: BookAccessType,
    default: BookAccessType.PURCHASE,
    description:
      'Kirish modeli: FREE (bepul), SUBSCRIPTION (faqat obuna, alohida sotilmaydi), PURCHASE (faqat xarid).',
  })
  @IsOptional()
  @IsEnum(BookAccessType)
  accessType?: BookAccessType;

  @ApiPropertyOptional({
    description: 'Narx, UZS (butun som). Faqat PURCHASEda majburiy.',
    example: 25000,
  })
  @ValidateIf(
    (dto: CreateBookDto) => (dto.accessType ?? BookAccessType.PURCHASE) === BookAccessType.PURCHASE,
  )
  @IsInt()
  @Min(0)
  price?: number;

  @ApiPropertyOptional({
    description:
      'Faqat elektron variant narxi, UZS (B5). Bo‘sh/`null` — alohida sotilmaydi. ' +
      '`price` endi "ikkalasi" narxi. Faqat PURCHASEda saqlanadi.',
    example: 12000,
    nullable: true,
  })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(1)
  ebookPrice?: number | null;

  @ApiPropertyOptional({
    description: 'Faqat audio variant narxi, UZS (B5). Bo‘sh/`null` — alohida sotilmaydi.',
    example: 16000,
    nullable: true,
  })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(1)
  audioPrice?: number | null;

  @ApiPropertyOptional({
    description:
      'Eksklyuziv davr tugashi (B6): shu paytdan kitob obunaga o‘tadi (accessType → ' +
      'SUBSCRIPTION, narxlar tozalanadi). Sotib olganlar huquqi saqlanadi. Faqat PURCHASEda; ' +
      'o‘tgan sana berilsa — darhol. `null` — o‘tmaydi.',
    example: '2027-01-15T00:00:00+05:00',
    nullable: true,
  })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  // Faqat kalendar sanasi (hafta/yil kuni ko'rinishlari `Date` ga
  // aylanmaydi); `strict` — 2027-02-30 jimgina 2-martga o'tmasin.
  @IsISO8601({ strict: true })
  @Matches(/^\d{4}-\d{2}-\d{2}(T[\d:.]+(Z|[+-]\d{2}:?\d{2})?)?$/, {
    message: 'subscriptionFrom: `2027-01-15` yoki `2027-01-15T00:00:00+05:00` ko‘rinishida',
  })
  subscriptionFrom?: string | null;

  @ApiPropertyOptional({
    description: 'Fiskalizatsiya (Payme soliq cheki): MXIK/ИКПУ kodi (tasnif.soliq.uz)',
    example: '00702001001000001',
  })
  @IsOptional()
  @IsString()
  mxikCode?: string;

  @ApiPropertyOptional({
    description: "Fiskalizatsiya: o'lchov birligi package_code (MXIK'ga bog'liq)",
    example: '1234567',
  })
  @IsOptional()
  @IsString()
  packageCode?: string;

  @ApiPropertyOptional({ description: "Fiskalizatsiya: QQS foizi (QQS'siz — 0)", example: 12 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100)
  vatPercent?: number;

  @ApiPropertyOptional({ example: 1925 })
  @IsOptional()
  @IsInt()
  @Min(0)
  publishedYear?: number;

  @ApiPropertyOptional({ example: '978-9943-01-234-5' })
  @IsOptional()
  @IsString()
  isbn?: string;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  sortOrder?: number;

  @ApiPropertyOptional({ enum: BookStatus, default: BookStatus.DRAFT })
  @IsOptional()
  @IsEnum(BookStatus)
  status?: BookStatus;

  @ApiProperty({
    type: [String],
    format: 'uuid',
    description: "Muallif ID'lari — kamida bitta (majburiy)",
  })
  @IsArray()
  @ArrayMinSize(1)
  @IsUUID('4', { each: true })
  authorIds: string[];

  @ApiProperty({
    type: [String],
    format: 'uuid',
    description: "Kategoriya ID'lari — kamida bitta (majburiy)",
  })
  @IsArray()
  @ArrayMinSize(1)
  @IsUUID('4', { each: true })
  categoryIds: string[];

  @ApiProperty({
    type: [String],
    format: 'uuid',
    description: "Kolleksiya ID'lari — kamida bitta (majburiy)",
  })
  @IsArray()
  @ArrayMinSize(1)
  @IsUUID('4', { each: true })
  collectionIds: string[];

  @ApiProperty({ type: [BookEditionInputDto], description: 'Kamida bitta format' })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => BookEditionInputDto)
  editions: BookEditionInputDto[];
}
