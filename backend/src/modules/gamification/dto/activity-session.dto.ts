import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { BookFormat } from '@modules/catalog/books/book-format.enum';

/**
 * Bitta heartbeat'dagi sahifa o'tishlarining yuqori chegarasi.
 *
 * 60 soniyalik oraliqda `minSecondsPerPage` (6 s) bilan ko'pi bilan
 * 10 ta sahifa hisoblanadi; 200 — qulay zaxira bilan, lekin
 * cheksiz massiv bilan xotirani to'ldirishga yo'l qo'ymaydi.
 */
const MAX_PAGE_TURNS = 200;

/** O'qish/tinglash o'rni (§4.2). */
export class ActivityPositionDto {
  @ApiPropertyOptional({ minimum: 0, maximum: 100 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  percent?: number;

  @ApiPropertyOptional({ minimum: 0, description: 'Bob tartibi (0 dan, §3.18)' })
  @IsOptional()
  @IsInt()
  @Min(0)
  chapterIndex?: number;

  @ApiPropertyOptional({ minimum: 1, description: 'Bosma bet raqami' })
  @IsOptional()
  @IsInt()
  @Min(1)
  printPage?: number;
}

export class CreateActivitySessionDto {
  @ApiProperty({
    maxLength: 64,
    description: 'Ilova yaratgan id — takroriy so‘rov yangi sessiya ochmaydi',
  })
  @IsString()
  @MaxLength(64)
  @Matches(/^[\w-]{8,64}$/, { message: 'clientSessionId: 8–64 ta harf, raqam, `_` yoki `-`' })
  clientSessionId: string;

  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  bookId: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  editionId?: string;

  @ApiProperty({ enum: BookFormat })
  @IsEnum(BookFormat)
  format: BookFormat;

  @ApiPropertyOptional({ maxLength: 128 })
  @IsOptional()
  @IsString()
  @MaxLength(128)
  deviceId?: string;

  @ApiProperty({ description: 'ISO-8601, mijoz vaqti' })
  @IsDateString()
  startedAt: string;

  @ApiPropertyOptional({ type: ActivityPositionDto })
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => ActivityPositionDto)
  startPosition?: ActivityPositionDto;
}

/** Heartbeat qamrab olgan vaqt oralig'i. */
export class ActivityIntervalDto {
  @ApiProperty({ description: 'ISO-8601' })
  @IsDateString()
  from: string;

  @ApiProperty({ description: 'ISO-8601' })
  @IsDateString()
  to: string;
}

export class EbookHeartbeatDto extends ActivityPositionDto {
  /**
   * Sahifa o'tishlari: to'liq ISO vaqt yoki `interval.from` dan
   * boshlab millisekund siljish (§4.2). Faqat `HH:mm:ss` qabul
   * qilinmaydi — oflayn batch noto'g'ri kunga tushardi.
   */
  @ApiPropertyOptional({ type: [String], maxItems: MAX_PAGE_TURNS })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_PAGE_TURNS)
  pageTurns?: Array<string | number>;
}

export class AudioHeartbeatDto extends ActivityPositionDto {
  @ApiProperty({ minimum: 0, description: 'Shu oraliqda haqiqatan ijro etilgan soniyalar' })
  @IsNumber()
  @Min(0)
  playingSeconds: number;

  @ApiPropertyOptional({ minimum: 0 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  positionSeconds?: number;

  @ApiPropertyOptional({ minimum: 0.5, maximum: 4, default: 1 })
  @IsOptional()
  @IsNumber()
  @Min(0.5)
  @Max(4)
  playbackRate?: number;
}

export class AppStateDto {
  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  foreground?: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  screenOn?: boolean;
}

export class HeartbeatDto {
  @ApiProperty({
    minimum: 1,
    description: 'Monoton o‘suvchi; takror kelgani e’tiborsiz qoldiriladi',
  })
  @IsInt()
  @Min(1)
  seq: number;

  @ApiProperty({ description: 'ISO-8601, mijoz vaqti' })
  @IsDateString()
  sentAt: string;

  @ApiProperty({ type: ActivityIntervalDto })
  @IsObject()
  @ValidateNested()
  @Type(() => ActivityIntervalDto)
  interval: ActivityIntervalDto;

  @ApiPropertyOptional({ type: EbookHeartbeatDto, nullable: true })
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => EbookHeartbeatDto)
  ebook?: EbookHeartbeatDto | null;

  @ApiPropertyOptional({ type: AudioHeartbeatDto, nullable: true })
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => AudioHeartbeatDto)
  audio?: AudioHeartbeatDto | null;

  @ApiPropertyOptional({ type: AppStateDto })
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => AppStateDto)
  app?: AppStateDto;
}

export class EndActivitySessionDto {
  @ApiProperty({ description: 'ISO-8601' })
  @IsDateString()
  endedAt: string;

  @ApiPropertyOptional({ type: ActivityPositionDto })
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => ActivityPositionDto)
  endPosition?: ActivityPositionDto;

  /** Faqat **maslahat** — server bobni qoplash bo'yicha tekshiradi (§4.3). */
  @ApiPropertyOptional({ type: [Number], maxItems: 200 })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(200)
  @IsInt({ each: true })
  @Min(0, { each: true })
  chaptersCompleted?: number[];
}
