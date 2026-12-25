import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { LocalizedText } from '@common/localization';
import { TocEntry } from '@modules/content/toc.types';
import { BookFormat } from '@modules/catalog/books/book-format.enum';

/** To'liq kontent delivery so'rovi (qurilma + format). */
export class ContentRequestDto {
  @ApiProperty({ description: "Qurilma identifikatori (ro'yxatdan o'tgan)" })
  @IsString()
  @MaxLength(200)
  deviceId: string;

  @ApiProperty({ enum: BookFormat })
  @IsEnum(BookFormat)
  format: BookFormat;

  @ApiPropertyOptional({
    description:
      'Oflayn uchun yuklab olish (B8). `true` — bepul audiokitobda faol obuna talab qilinadi, ' +
      'aks holda `403 OFFLINE_REQUIRES_SUBSCRIPTION`. Berilmasa — eski xatti-harakat (v1).',
  })
  @IsOptional()
  @IsBoolean()
  offline?: boolean;
}

/**
 * Bitta bob/qism (yoki bitta fayl). Ilova `url`'dan shifrlangan faylni yuklab,
 * `wrappedKey`'ni qurilma maxfiy kaliti bilan ochib DEK'ni oladi, so'ng `iv`
 * bilan AES-256-CTR'da deshifrlaydi.
 */
export class DeliveryChapterDto {
  @ApiProperty({ description: 'Bob tartibi (0 dan)', example: 0 })
  order: number;

  @ApiPropertyOptional({ nullable: true, description: "Bob nomi (ko'p bobli audio)" })
  title: LocalizedText | null;

  @ApiProperty({ description: 'Shifrlangan faylga signed GET URL' })
  url: string;

  @ApiProperty({ description: "Qurilma ochiq kaliti bilan o'ralgan DEK (RSA-OAEP), base64" })
  wrappedKey: string;

  @ApiProperty({ description: 'Kontent IV, hex' })
  iv: string;

  @ApiPropertyOptional({ nullable: true, description: 'Asl fayl MIME turi' })
  mime: string | null;

  @ApiPropertyOptional({ nullable: true, description: 'Bob davomiyligi, sekund (audio)' })
  durationSeconds: number | null;
}

/**
 * To'liq kontent delivery javobi. **Doim `chapters[]`** — e-kitob va bir
 * faylли audio = 1 elementli massiv; bob bo'lib yuklangan audio = ko'p element
 * (`order` bo'yicha tartiblangan). Kontent server orqali oqmaydi.
 */
export class DeliveryDto {
  @ApiProperty({ example: 'aes-256-ctr' })
  algo: string;

  @ApiProperty({ type: [DeliveryChapterDto], description: "Boblar (order bo'yicha)" })
  chapters: DeliveryChapterDto[];

  @ApiPropertyOptional({
    nullable: true,
    description: 'E-kitob mundarijasi (TOC) — [{title, anchor, percent}]; audio/null',
  })
  toc: TocEntry[] | null;

  @ApiProperty({ description: 'Litsenziya muddati (offline kirish shu vaqtgacha)' })
  expiresAt: Date;

  @ApiProperty({ description: 'Signed URL amal qilish muddati, sekund' })
  urlExpiresIn: number;
}

/** Faol litsenziya ko'rinishi (kutubxona javobi). */
export class LicenseDto {
  @ApiProperty()
  bookId: string;

  @ApiProperty()
  deviceId: string;

  @ApiProperty()
  expiresAt: Date;
}
