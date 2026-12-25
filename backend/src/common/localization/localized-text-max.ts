import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import {
  CONTENT_LOCALES,
  DEFAULT_CONTENT_LOCALE,
  LATIN_CONTENT_LOCALES,
  LocalizedText,
} from './content-locale';
import { IsLatinScript } from './no-cyrillic.validator';

/** Bir xil chegara uchun bitta class — Swagger sxemasi takrorlanmasin. */
const CACHE = new Map<number, new () => LocalizedText>();

/**
 * Uzunligi cheklangan ko'p tilli matn DTO'sini yasaydi.
 *
 * v2 shartnomasida deyarli har bir matn maydonining o'z chegarasi bor
 * (turkum nomi ≤ 80, banner `eyebrow` ≤ 24, `ctaLabel` ≤ 16 va h.k.) —
 * chegara ilova maketiga bog'liq, uzun matn kartani buzadi. Har biriga
 * qo'lda to'rt tilni yozish o'rniga shu fabrika ishlatiladi.
 *
 * `uz` majburiy, qolgan tillar ixtiyoriy (v2 qoidasi: bo'sh tarjima
 * yuborilmaydi). Chegara **har bir tilga alohida** qo'llanadi.
 *
 * @example
 * class CreateSeriesDto {
 *   @ValidateNested() @IsObject() @Type(() => LocalizedTextMax(80))
 *   name: LocalizedText;
 * }
 */
export function LocalizedTextMax(maxLength: number): new () => LocalizedText {
  const cached = CACHE.get(maxLength);
  if (cached) {
    return cached;
  }

  // Har chaqiruvda yangi class yaratilsa, Swagger bir xil nomli o'nlab
  // sxema qayd qilardi va `@Type()` har safar boshqa constructor olardi.
  class BoundedLocalizedText {}
  Object.defineProperty(BoundedLocalizedText, 'name', {
    value: `LocalizedText${maxLength}`,
  });

  for (const locale of CONTENT_LOCALES) {
    const required = locale === DEFAULT_CONTENT_LOCALE;
    // `type: String` shart: dekoratorlar dinamik qo'llanadi, ya'ni
    // TypeScript `design:type` metadata'sini chiqarmaydi va Swagger
    // maydon turini o'sha class deb o'ylab, "circular dependency"
    // xatosi bilan ishga tushishni to'xtatardi.
    const decorators = [
      required
        ? ApiProperty({ type: String, maxLength, example: 'Binafsha shuʼlasi' })
        : ApiPropertyOptional({ type: String, maxLength }),
      ...(required ? [IsNotEmpty()] : [IsOptional()]),
      IsString(),
      MaxLength(maxLength),
      // Lotin yozuvidagi maydonlarga: kirill matn u yerga tushib
      // qolmasin. Shart `required` **emas** — "majburiy" va "lotin
      // yozuvida" ikki boshqa narsa (`LATIN_CONTENT_LOCALES`
      // izohiga qarang). `LocalizedTextDto` ham shu ro'yxatdan
      // oziqlanadi: ikki shakl bitta shartnomani ifodalaydi.
      ...(LATIN_CONTENT_LOCALES.has(locale) ? [IsLatinScript()] : []),
    ];
    for (const decorate of decorators) {
      decorate(BoundedLocalizedText.prototype, locale);
    }
  }

  const result = BoundedLocalizedText as unknown as new () => LocalizedText;
  CACHE.set(maxLength, result);
  return result;
}
