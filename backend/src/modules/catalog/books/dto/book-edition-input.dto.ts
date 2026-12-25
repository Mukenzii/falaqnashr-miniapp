import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsEnum, IsInt, IsOptional, IsString, Min } from 'class-validator';
import { BookFormat } from '../book-format.enum';

/** Kitob formati (edition) yaratish/yangilash uchun kirish. */
export class BookEditionInputDto {
  @ApiProperty({ enum: BookFormat })
  @IsEnum(BookFormat)
  format: BookFormat;

  @ApiPropertyOptional({ description: 'Diktor (faqat audio)', example: "Akmal Po'latov" })
  @IsOptional()
  @IsString()
  narrator?: string;

  @ApiPropertyOptional({
    description:
      'Davomiylik, sekund (faqat audio). Ixtiyoriy — audio fayl shifrlanganda ' +
      'avtomat aniqlanadi va yoziladi; kiritsangiz, avto-qiymat keyin ustidan yozadi.',
    example: 18540,
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  durationSeconds?: number;

  @ApiPropertyOptional({
    description:
      "Sahifalar soni (faqat e-kitob). EPUB reflowable — qat'iy bet yo'q; mobil " +
      "reader o'zi hisoblaydi. Bu yerga bosma nashr jami beti (taxminiy) kiritiladi.",
    example: 320,
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  pageCount?: number;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
