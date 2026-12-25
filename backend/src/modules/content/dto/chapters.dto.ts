import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn } from 'class-validator';
import { LocalizedTextDto } from '@common/localization';
import { BookFormat } from '@modules/catalog/books/book-format.enum';
import { EbookChapterItemDto } from '@modules/catalog/books/dto/chapter-map.dto';

/**
 * `GET /books/:id/chapters?format=` parametri.
 *
 * `AUDIO` — tayyor audio boblar. `EBOOK` — mundarija bandlari va ularga
 * mos **bosma bet** raqami (content.md §7): mundarijaning o'zi
 * `GET /books/:id` da allaqachon ochiq, `printPage` esa faqat shu
 * yerda — u admin moslik jadvalidan keladi.
 */
export class ChaptersQueryDto {
  @ApiProperty({ enum: BookFormat, example: BookFormat.AUDIO })
  @IsIn([BookFormat.AUDIO, BookFormat.EBOOK])
  format: BookFormat;
}

/** Bitta audio bob (§3.17). */
export class ChapterItemDto {
  @ApiProperty({
    description:
      'Bob raqami, 0 dan. `POST /books/:id/content` javobidagi `chapters[].order` ' +
      "bilan aynan bir xil — bob o'chirilsa oraliq qolishi mumkin.",
    example: 0,
  })
  order: number;

  @ApiPropertyOptional({
    type: LocalizedTextDto,
    nullable: true,
    description: 'Bob nomi. `/content` dagi `chapters[].title` bilan bir xil shakl.',
  })
  title: LocalizedTextDto | null;

  @ApiPropertyOptional({ nullable: true, description: 'Bob davomiyligi, sekund' })
  durationSeconds: number | null;
}

/**
 * `GET /books/:id/chapters` javobi.
 *
 * Ochiq: bob ro'yxati kirish huquqisiz ham ko'rinadi (§3.17) — kitob
 * sahifasida "Boblar · 18" bo'limi obunasiz ham chiziladi. Kontentning
 * o'zi baribir litsenziya orqali beriladi.
 */
export class BookChaptersDto {
  @ApiProperty({ enum: BookFormat })
  format: BookFormat;

  @ApiProperty({
    type: [ChapterItemDto],
    description: '`EBOOK` da elementlar `EbookChapterItemDto` shaklida keladi',
  })
  items: ChapterItemDto[] | EbookChapterItemDto[];
}
