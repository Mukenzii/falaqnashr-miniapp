import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { BaseResponseDto } from '@common/swagger';
import { LocalizedTextDto } from '@common/localization';
import { AuthorDto } from '../../authors/dto/author.dto';
import { CategoryDto } from '../../categories/dto/category.dto';
import { CollectionDto } from '../../collections/dto/collection.dto';
import { BookFormat } from '../book-format.enum';
import { BookStatus } from '../book-status.enum';
import { BookAccessType } from '../book-access-type.enum';

export class BookEditionDto extends BaseResponseDto {
  @ApiProperty({ enum: BookFormat })
  format: BookFormat;

  @ApiPropertyOptional({ nullable: true })
  narrator: string | null;

  @ApiPropertyOptional({ nullable: true, description: 'Davomiylik, sekund (audio)' })
  durationSeconds: number | null;

  @ApiPropertyOptional({ nullable: true, description: 'Sahifalar soni (e-kitob)' })
  pageCount: number | null;

  @ApiProperty({ example: true })
  isActive: boolean;

  @ApiProperty({
    example: true,
    description:
      "Bepul namuna bormi. `true` bo'lsa `GET /books/:id/preview?format=…` 200 qaytaradi " +
      "(tayyor PREVIEW asset, qulflanmagan). Ilova probe so'rovlari o'rniga shuni o'qiydi.",
  })
  hasPreview: boolean;
}

export class BookDto extends BaseResponseDto {
  @ApiProperty({ type: LocalizedTextDto })
  title: LocalizedTextDto;

  @ApiPropertyOptional({ type: LocalizedTextDto, nullable: true })
  description: LocalizedTextDto | null;

  @ApiPropertyOptional({ nullable: true })
  slug: string | null;

  @ApiPropertyOptional({ nullable: true })
  coverUrl: string | null;

  @ApiProperty({ enum: BookAccessType, example: BookAccessType.PURCHASE })
  accessType: BookAccessType;

  @ApiPropertyOptional({
    nullable: true,
    description:
      'Narx, UZS (butun som). Faqat PURCHASEda. B5 dan beri — **ikkala format** ("ikkalasi") narxi',
    example: 19999,
  })
  price: number | null;

  @ApiPropertyOptional({
    nullable: true,
    description: 'Faqat elektron variant narxi (B5). `null` — alohida sotilmaydi',
    example: 12000,
  })
  ebookPrice: number | null;

  @ApiPropertyOptional({
    nullable: true,
    description: 'Faqat audio variant narxi (B5). `null` — alohida sotilmaydi',
    example: 16000,
  })
  audioPrice: number | null;

  @ApiPropertyOptional({
    nullable: true,
    description:
      'Eksklyuziv davr tugashi (B6): shu paytdan kitob obunaga o‘tadi. Ilova "1 oydan keyin ' +
      'obunada" yozuvini shundan chizadi. O‘tgandan keyin ham qoladi (accessType SUBSCRIPTION)',
  })
  subscriptionFrom: Date | null;

  @ApiPropertyOptional({ nullable: true, example: 1925 })
  publishedYear: number | null;

  @ApiPropertyOptional({ nullable: true })
  isbn: string | null;

  @ApiProperty({ example: 0 })
  sortOrder: number;

  @ApiProperty({ enum: BookStatus, example: BookStatus.PUBLISHED })
  status: BookStatus;

  @ApiProperty({ description: "O'rtacha reyting (0–5)", example: '4.50' })
  avgRating: string;

  @ApiProperty({ description: 'Sharhlar soni', example: 12 })
  reviewCount: number;

  @ApiProperty({ type: [AuthorDto] })
  authors: AuthorDto[];

  @ApiProperty({ type: [CategoryDto] })
  categories: CategoryDto[];

  @ApiProperty({ type: [CollectionDto] })
  collections: CollectionDto[];

  @ApiProperty({ type: [BookEditionDto] })
  editions: BookEditionDto[];

  @ApiProperty({
    description:
      "Kitob foydalanuvchining saqlanganlar ro'yxatidami. Tokensiz chaqiruvda " +
      'har doim `false`; qiymat keshga tushmaydi',
  })
  isSaved: boolean;
}
