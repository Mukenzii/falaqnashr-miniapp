import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, IsString, IsUUID, Max, Min } from 'class-validator';
import { BookFormat } from '../book-format.enum';
import { PopularPeriod, normalizePopularPeriod } from '../book-sort.enum';
import { MAX_DURATION_SECONDS } from './book-filter.dto';

/** `limit` ning chegarasi — `BooksController.parseLimit` bilan bir xil. */
const MAX_LIMIT = 50;
const DEFAULT_LIMIT = 10;

/**
 * `GET /books/popular` parametrlari (saralash hisoboti 2026-11-06 §3).
 *
 * **Nega DTO, ilgarigi uchta alohida `@Query()` emas.** Endpoint
 * `categoryId` va `maxDurationSeconds` ni ham qabul qila boshladi,
 * ya'ni parametrlar soni beshga chiqdi; `ValidationPipe`
 * `forbidNonWhitelisted` bilan ishlaydi, shuning uchun ularning
 * hammasi **bitta** DTO da bo'lishi kerak — aralash yozilsa
 * ro'yxatda yo'q parametr 400 olardi.
 *
 * `categoryId` va `maxDurationSeconds` **filtr**, saralash emas:
 * ilgari ular jimgina e'tiborsiz qolardi, ya'ni janr chipi
 * "Barchasi" bilan bir xil ro'yxat ko'rsatardi (hisobot §3).
 */
export class PopularFilterDto {
  /**
   * **Chegaradan oshsa ham 400 berilmaydi, qisqartiriladi.**
   *
   * Ilgari bu parametr `BooksController.parseLimit` orqali o'tardi
   * va 1..50 oralig'iga qirqilardi. `@Max(50)` qo'yilsa xulq
   * o'zgarardi, chunki qiymat **admin sozlamasidan** kelishi
   * mumkin: `homeSections` JSON'idagi `limit`
   * (`home-sections.defaults.ts`) hech qayerda 50 ga
   * solishtirilmaydi, ya'ni admin 60 yozsa bosh sahifaning butun
   * "Eng ko'p tinglangan" javoni 400 bo'lib qolardi — klient
   * xatosi bo'lmasa ham.
   */
  @ApiPropertyOptional({ maximum: MAX_LIMIT, default: DEFAULT_LIMIT })
  @IsOptional()
  @Type(() => Number)
  limit?: number;

  @ApiPropertyOptional({ enum: BookFormat })
  @IsOptional()
  @IsEnum(BookFormat)
  format?: BookFormat;

  @ApiPropertyOptional({
    enum: PopularPeriod,
    default: PopularPeriod.MONTH,
    description: '`week`/`month`/`quarter` — `7d`/`30d`/`90d` ning eski nomlari, qabul qilinadi',
  })
  @IsOptional()
  @Transform(({ value }) => normalizePopularPeriod(value))
  @IsEnum(PopularPeriod)
  period?: PopularPeriod;

  // `@IsUUID('4')` — `BookFilterDto.categoryId` bilan **bir xil**:
  // bitta chip id'si ikki endpointda turlicha qabul qilinmasin.
  // (`/books/recommended` esa `ParseUUIDPipe` bilan har qanday
  // versiyani oladi — bu nomuvofiqlik shu o'zgarishdan oldin ham
  // bor edi va alohida hal qilinadi.)
  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Faqat shu turkumdagi kitoblar (UUID v4)',
  })
  @IsOptional()
  @IsUUID('4')
  categoryId?: string;

  @ApiPropertyOptional({
    description:
      'Audio davomiyligi shu soniyadan oshmasin ("1 soatgacha" = 3600). ' +
      "`format` berilsa, u `AUDIO` bo'lishi kerak",
    minimum: 1,
    example: 3600,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_DURATION_SECONDS)
  maxDurationSeconds?: number;

  /**
   * **Ishlatilmaydi, lekin qabul qilinadi.**
   *
   * Til `?lang=` yoki `x-lang` orqali keladi
   * (`QueryResolver(['lang'])`, `app.module.ts`) va javobni i18n
   * qatlami lokalizatsiya qiladi — DTO unga tegmaydi. Lekin global
   * `ValidationPipe` `forbidNonWhitelisted` bilan ishlaydi, ya'ni
   * DTO'da e'lon qilinmagan parametr **400** beradi. Maydon
   * bo'lmasa `GET /books/popular?lang=ru` ishlamay qolardi:
   * ilgari bu endpoint uchta alohida `@Query('x')` bilan yozilgan
   * va qo'shimcha parametrni jimgina e'tiborsiz qoldirardi
   * (`/books/new` va `/books/recommended` hozir ham shunday —
   * jonli tekshirildi: ular 200, `/books` esa aynan shu sababdan
   * 400).
   */
  @ApiPropertyOptional({ description: "Javob tili — i18n qatlami o'qiydi" })
  @IsOptional()
  @IsString()
  lang?: string;

  /**
   * Berilmagan va xato qiymatlarni to'ldiradi — `parseLimit` ning
   * aynan o'sha mantiqi (son emas → standart, chegaradan tashqari
   * → qirqiladi).
   */
  get effectiveLimit(): number {
    const parsed = Math.trunc(Number(this.limit));
    // `< 1` ham standartga tushadi (`?limit=0`, `?limit=`): bitta
    // elementli javon so'ralgan narsa emas, terilish xatosi.
    return Number.isFinite(parsed) && parsed >= 1 ? Math.min(parsed, MAX_LIMIT) : DEFAULT_LIMIT;
  }

  get effectivePeriod(): PopularPeriod {
    return this.period ?? PopularPeriod.MONTH;
  }
}
