import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { IsLatinScript } from './no-cyrillic.validator';

/**
 * Tarjimalanadigan matn maydoni uchun kiruvchi DTO (admin panel yuboradi).
 * `uz` (lotin) majburiy; `uz-Cyrl` admin panelda avto-transliteratsiya
 * qilinib yuboriladi. `ru`/`en` kelajakda — kod o'zgaradi, DB migratsiyasi yo'q.
 *
 * @example
 * @ValidateNested() @Type(() => LocalizedTextDto)
 * @ApiProperty({ type: LocalizedTextDto })
 * title: LocalizedTextDto;
 */
export class LocalizedTextDto {
  @ApiProperty({ description: "O'zbekcha (lotin)", example: 'Oʻtkan kunlar' })
  @IsString()
  @IsNotEmpty()
  // Kirill matn **lotin** maydoniga tushib qolmasin: ikki maydon
  // o'rni almashtirilsa, ilova lotin yozuvini tanlagan
  // foydalanuvchiga kirill matn ko'rsatardi (mobil hisoboti
  // 2026-11-05 §1.3). Teskari tekshiruv **ataylab yo'q** —
  // izohi `no-cyrillic.validator.ts` da. Qaysi maydonlar lotin
  // yozuvida — `LATIN_CONTENT_LOCALES` (`uz`, `en`);
  // `LocalizedTextMax` ham shu ro'yxatdan oziqlanadi.
  @IsLatinScript()
  uz: string;

  @ApiPropertyOptional({ description: "O'zbekcha (kirill)", example: 'Ўтган кунлар' })
  @IsOptional()
  @IsString()
  'uz-Cyrl'?: string;

  @ApiPropertyOptional({ description: 'Ruscha (kelajakda)' })
  @IsOptional()
  @IsString()
  ru?: string;

  @ApiPropertyOptional({ description: 'Inglizcha (kelajakda)' })
  @IsOptional()
  @IsString()
  // `uz` bilan bir xil sabab: inglizcha maydondagi kirill matn ham
  // o'qilmaydi. Ro'yxat — `LATIN_CONTENT_LOCALES`.
  @IsLatinScript()
  en?: string;
}
