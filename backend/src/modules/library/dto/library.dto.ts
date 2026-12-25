import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsDateString,
  IsEnum,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { PaginationDto } from '@common/dto';
import { BookFormat } from '@modules/catalog/books/book-format.enum';
import { Book } from '@modules/catalog/books/book.entity';
import { ReadingProgress } from '../reading-progress.entity';
import { Bookmark } from '../bookmark.entity';

/**
 * Kutubxona tablari. `AUDIO` va `FINISHED` — v2 da qo'shilgan (§3.20).
 * `DOWNLOADED` ilovada ham lokal sanaladi, lekin server tomoni qoladi.
 */
export enum LibraryTab {
  ALL = 'ALL',
  SAVED = 'SAVED',
  PURCHASED = 'PURCHASED',
  DOWNLOADED = 'DOWNLOADED',
  NOW_READING = 'NOW_READING',
  /** Kutubxonadagi audio nashri bor kitoblar. */
  AUDIO = 'AUDIO',
  /** "Mening javonim" — bir marta tugatilganlar, `finishedAt` bo'yicha. */
  FINISHED = 'FINISHED',
}

/** Kutubxona tartibi (§3.20). */
export enum LibrarySort {
  /** So'nggi faollik — mavjud (va standart) xatti-harakat. */
  RECENT = 'recent',
  TITLE = 'title',
  PROGRESS = 'progress',
}

/** Kutubxona ro'yxati query — sahifalash (page/limit) + tab + tartib. */
export class LibraryQueryDto extends PaginationDto {
  @ApiPropertyOptional({ enum: LibraryTab, default: LibraryTab.ALL })
  @IsOptional()
  @IsEnum(LibraryTab)
  tab?: LibraryTab;

  @ApiPropertyOptional({ enum: LibrarySort, default: LibrarySort.RECENT })
  @IsOptional()
  @IsEnum(LibrarySort)
  sort?: LibrarySort;
}

/** Kitobni o'qish holati (§3.20). */
export enum BookProgressStatus {
  NOT_STARTED = 'NOT_STARTED',
  IN_PROGRESS = 'IN_PROGRESS',
  FINISHED = 'FINISHED',
}

/**
 * Kutubxona elementidagi o'qish holati (§3.20).
 *
 * `percent` — **oxirgi ochilgan format** progressi.
 *
 * `status` — **joriy** holat (mobil feedback #27): kitob bir marta
 * tugatilgan bo'lsa ham, qayta o'qish boshlangach (0 < foiz < 100)
 * `IN_PROGRESS` ga qaytadi. Tugatilganlik belgisi yo'qolmaydi —
 * "Mening javonim" ro'yxati `finishedAt` ga tayanadi, `status` ga
 * emas.
 */
export class MyProgressDto {
  @ApiProperty({ description: 'Oxirgi format progressi, 0–100' })
  percent: number;

  @ApiProperty({ enum: BookProgressStatus })
  status: BookProgressStatus;

  @ApiPropertyOptional({ enum: BookFormat, nullable: true })
  lastFormat: BookFormat | null;

  @ApiPropertyOptional({ nullable: true, description: 'Joriy bob sarlavhasi' })
  chapterTitle: string | null;

  @ApiPropertyOptional({ nullable: true, description: 'Oxirigacha qolgan taxminiy daqiqa' })
  remainingMinutes: number | null;

  @ApiPropertyOptional({ nullable: true })
  lastOpenedAt: Date | null;
}

/**
 * `GET /library/counts` javobi (§3.20). `DOWNLOADED` yo'q — ilova uni
 * o'zi sanaydi (yuklab olinganlar faqat qurilmada).
 */
export class LibraryCountsDto {
  @ApiProperty() ALL: number;
  @ApiProperty() NOW_READING: number;
  @ApiProperty() AUDIO: number;
  @ApiProperty() SAVED: number;
  @ApiProperty() PURCHASED: number;
  @ApiProperty() FINISHED: number;
}

/**
 * Butun son maydonlari uchun yuqori chegara.
 *
 * Postgres `integer` 2 147 483 647 dan oshsa `22003` bilan yiqiladi va u
 * `AllExceptionsFilter` da 500 ga aylanib, har so'rovda Telegram
 * ogohlantirishini ham chiqaradi. Chegara real qiymatlardan ancha baland,
 * lekin ValidationPipe uni 400 bilan to'xtatadi.
 */
const MAX_POSITION = 100_000_000;

/**
 * Progress yangilash (ilova davriy yuboradi).
 *
 * Yangi maydonlarning hammasi **ixtiyoriy**: eski ilova faqat
 * `{ format, position, percent }` yuboradi va avvalgidek 200 oladi
 * (§3.18).
 */
export class UpsertProgressDto {
  @ApiProperty({ enum: BookFormat })
  @IsEnum(BookFormat)
  format: BookFormat;

  @ApiProperty({ description: 'Pozitsiya: audio — bob ichidagi sekund', example: 754 })
  @IsInt()
  @Min(0)
  @Max(MAX_POSITION)
  position: number;

  @ApiProperty({
    description:
      'Progress foizi 0–100. O\'nlik son qabul qilinadi: 94.5 ni 95 ga yaxlitlash kitobni xato "tugatildi" qilardi.',
    example: 37.5,
  })
  // `maxDecimalPlaces` ataylab yo'q: ilova `position / total * 100` dan
  // 33.3333 kabi qiymat yasaydi va uni 400 bilan rad etish o'qilgan joyni
  // yo'qotardi. Ustun `numeric(5,2)`, serverda yaxlitlanadi.
  @IsNumber()
  @Min(0)
  @Max(100)
  percent: number;

  @ApiPropertyOptional({
    description:
      'Bob raqami, 0 dan boshlanadi. AUDIO uchun kitob foizini server shundan hisoblaydi.',
    example: 3,
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_POSITION)
  chapterIndex?: number;

  @ApiPropertyOptional({ description: 'Bosma sahifa raqami', example: 259 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_POSITION)
  printPage?: number;

  @ApiPropertyOptional({
    description: 'Qurilmada yozuv yaratilgan vaqt (ISO). Oflayn rejim uchun: eng yangisi yutadi.',
  })
  @IsOptional()
  @IsDateString()
  clientUpdatedAt?: string;

  @ApiPropertyOptional({ description: 'Yozgan qurilma (diagnostika)' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  deviceId?: string;
}

/**
 * Xatcho'pning aniq joylashuvi (§3.27).
 *
 * Maydon nomlari iqtiboslardagi `locator` bilan **bir xil** (§3.26), chunki
 * ilova ikkalasini bitta serializator bilan yasaydi. Shuning uchun §3.26
 * ning to'liq shakli qabul qilinadi: xatcho'p uchun faqat `blockStart` va
 * `offStart` kerak, qolganlari ixtiyoriy va o'zgartirilmasdan saqlanadi.
 *
 * Shaklsiz `jsonb` qilib qo'ymadik: har foydalanuvchidan cheksiz JSON
 * qabul qilgandan ko'ra, ma'lum maydonlarni chegaralari bilan olish
 * xavfsizroq. Yangi maydon kerak bo'lsa — shu yerga ongli qo'shiladi.
 */
export class BookmarkLocatorDto {
  @ApiProperty({ description: 'Matn blokining tartib raqami', example: 41 })
  @IsInt()
  @Min(0)
  @Max(MAX_POSITION)
  blockStart: number;

  @ApiProperty({ description: 'Blok ichidagi belgi siljishi', example: 0 })
  @IsInt()
  @Min(0)
  @Max(MAX_POSITION)
  offStart: number;

  @ApiPropertyOptional({ description: 'Tugash bloki (iqtibosdan meros)', example: 41 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_POSITION)
  blockEnd?: number;

  @ApiPropertyOptional({ description: 'Tugash siljishi', example: 74 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_POSITION)
  offEnd?: number;

  @ApiPropertyOptional({ description: 'Kitob foizi', example: 3.8 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  percent?: number;

  @ApiPropertyOptional({ description: 'Bob raqami, 0 dan', example: 1 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_POSITION)
  chapterIndex?: number;

  @ApiPropertyOptional({ description: 'Bosma sahifa', example: 12 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_POSITION)
  printPage?: number;
}

/**
 * Xatcho'p yaratish.
 *
 * Yangi maydonlarning hammasi ixtiyoriy (§3.27): eski ilova faqat
 * `{ format, position, note? }` yuboradi va avvalgidek ishlaydi.
 */
export class CreateBookmarkDto {
  @ApiProperty({ enum: BookFormat })
  @IsEnum(BookFormat)
  format: BookFormat;

  @ApiProperty({ description: 'Pozitsiya: AUDIO — bob ichidagi sekund; EBOOK — qurilma sahifasi' })
  @IsInt()
  @Min(0)
  @Max(MAX_POSITION)
  position: number;

  @ApiPropertyOptional({
    maxLength: 64,
    description:
      'Idempotentlik kaliti (feedback #13). Bir xil `clientId` bilan qayta ' +
      "yuborilsa yangi xatcho'p yaratilmaydi — mavjudi yangilanadi va " +
      'qaytariladi. Berilmasa dedup yo‘q (eski ilova avvalgidek ishlaydi)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  clientId?: string;

  @ApiPropertyOptional({ description: 'Izoh/sarlavha' })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  note?: string;

  @ApiPropertyOptional({
    description: "Bob raqami, 0 dan (AUDIO). Usiz boshqa bob xatcho'pi noto'g'ri joyga sakraydi.",
    example: 2,
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_POSITION)
  chapterIndex?: number;

  @ApiPropertyOptional({
    description: 'Kitob foizi 0–100 (EBOOK) — qurilmadan mustaqil joy.',
    example: 3.8,
  })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  percent?: number;

  @ApiPropertyOptional({ type: BookmarkLocatorDto, description: 'Aniq sakrash uchun joylashuv' })
  @IsOptional()
  // `@IsObject()` shart: `@ValidateNested()` yolg'iz o'zi **massivni**
  // o'tkazib yuboradi (class-validator uni element-element tekshiradi,
  // bo'sh massiv esa shartsiz o'tadi). Natijada bazaga massiv tushib,
  // ilova `locator.blockStart` o'qiganda `undefined` olardi.
  @IsObject()
  @ValidateNested()
  @Type(() => BookmarkLocatorDto)
  locator?: BookmarkLocatorDto;
}

/** Progress ko'rinishi (javob). */
export class ProgressDto {
  @ApiProperty()
  bookId: string;

  @ApiProperty({ enum: BookFormat })
  format: BookFormat;

  @ApiProperty({ description: 'AUDIO — bob ichidagi sekund' })
  position: number;

  @ApiProperty({ description: "Kitob foizi 0–100 (o'nlik)" })
  percent: number;

  @ApiPropertyOptional({ nullable: true, description: 'Bob raqami, 0 dan' })
  chapterIndex: number | null;

  @ApiPropertyOptional({ nullable: true, description: 'Bosma sahifa' })
  printPage: number | null;

  @ApiPropertyOptional({
    nullable: true,
    description: "Kitob birinchi marta tugatilgan vaqt. Qayta o'qishda o'chmaydi.",
  })
  finishedAt: Date | null;

  @ApiProperty()
  updatedAt: Date;

  static from(p: ReadingProgress): ProgressDto {
    const dto = new ProgressDto();
    dto.bookId = p.bookId;
    dto.format = p.format;
    dto.position = p.position;
    dto.percent = p.percent;
    dto.chapterIndex = p.chapterIndex;
    dto.printPage = p.printPage;
    dto.finishedAt = p.finishedAt;
    dto.updatedAt = p.updatedAt;
    return dto;
  }
}

/** Xatcho'p ko'rinishi (javob). */
export class BookmarkDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  bookId: string;

  @ApiProperty({ enum: BookFormat })
  format: BookFormat;

  @ApiProperty()
  position: number;

  @ApiPropertyOptional()
  note: string | null;

  @ApiPropertyOptional({ nullable: true, description: 'Bob raqami, 0 dan (AUDIO)' })
  chapterIndex: number | null;

  @ApiPropertyOptional({ nullable: true, description: 'Kitob foizi (EBOOK)' })
  percent: number | null;

  @ApiPropertyOptional({ type: BookmarkLocatorDto, nullable: true })
  locator: BookmarkLocatorDto | null;

  @ApiPropertyOptional({
    nullable: true,
    description:
      'Ilova bergan idempotentlik kaliti (#13). Javobda qaytadi, shunda ilova ' +
      "mahalliy xatcho'pini serverdagi yozuv bilan moslashtira oladi (masalan " +
      "qayta o'rnatishdan keyin) va uni ikkinchi marta yuborishi shart emas",
  })
  clientId: string | null;

  @ApiProperty()
  createdAt: Date;

  static from(b: Bookmark): BookmarkDto {
    const dto = new BookmarkDto();
    dto.id = b.id;
    dto.bookId = b.bookId;
    dto.format = b.format;
    dto.position = b.position;
    dto.note = b.note;
    dto.chapterIndex = b.chapterIndex;
    dto.percent = b.percent;
    dto.locator = b.locator;
    dto.clientId = b.clientId ?? null;
    dto.createdAt = b.createdAt;
    return dto;
  }
}

/** `GET /library/continue?format=` — ixtiyoriy format filtri. */
export class ContinueQueryDto {
  @ApiPropertyOptional({
    enum: BookFormat,
    description:
      'Berilsa — shu formatda progressi eng yangi BITTA kitob (Asosiy ' +
      '"O\'QILYAPTI" va "TINGLANYAPTI" kartalari). Berilmasa — oxirgi ochilgani.',
  })
  @IsOptional()
  @IsEnum(BookFormat)
  format?: BookFormat;
}

/**
 * Progress + server hisoblagan qo'shimchalar (§3.18).
 *
 * Bazada saqlanmaydi: qolgan vaqt boblar davomiyligi va sahifalar sonidan
 * har so'rovda hisoblanadi, shunda admin kontentni yangilaganda eskirgan
 * qiymat qolib ketmaydi.
 */
export class ProgressDetailDto extends ProgressDto {
  @ApiPropertyOptional({
    nullable: true,
    description: 'Oxirigacha qolgan vaqt, sekund (asosan AUDIO uchun aniq)',
  })
  remainingSeconds: number | null;

  @ApiPropertyOptional({ nullable: true, description: 'Oxirigacha qolgan taxminiy daqiqa' })
  remainingMinutes: number | null;

  @ApiPropertyOptional({ nullable: true, description: 'Kitobdagi jami bosma sahifa (EBOOK)' })
  printPageTotal: number | null;

  @ApiPropertyOptional({ nullable: true, description: 'Joriy bob davomiyligi, sekund (AUDIO)' })
  chapterDurationSeconds: number | null;

  @ApiPropertyOptional({
    isArray: true,
    type: Number,
    description: 'Tugatilgan boblar raqamlari (AUDIO). Joriy bobdan oldingilar.',
  })
  completedChapters: number[];
}

/**
 * `GET /library/continue` javobi (§3.18).
 *
 * `book` va `progress` — **mavjud maydonlar, shakli o'zgarmaydi**:
 * do'kondagi v1 ilova va v2 ning Asosiy sahifasi aynan shularni o'qiydi.
 * Qolganlari qo'shimcha; eski ilova ularni e'tiborsiz qoldiradi.
 */
export class ContinueDto {
  @ApiProperty({ description: "Kitob, to'liq `editions[]` bilan" })
  book: Book;

  @ApiProperty({ type: ProgressDto, description: 'Oxirgi format progressi (mavjud maydon)' })
  progress: ProgressDto;

  @ApiProperty({ enum: BookFormat, description: 'Oxirgi ochilgan format' })
  lastFormat: BookFormat;

  @ApiProperty({ description: 'Oxirgi ochilgan vaqt' })
  lastOpenedAt: Date;

  @ApiPropertyOptional({ type: ProgressDetailDto, nullable: true })
  ebookProgress: ProgressDetailDto | null;

  @ApiPropertyOptional({ type: ProgressDetailDto, nullable: true })
  audioProgress: ProgressDetailDto | null;
}
