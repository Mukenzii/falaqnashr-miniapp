import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { PaginationDto } from '@common/dto';
import { parseQueryBool } from '@common/dto/query-bool';
import { SOURCE_CODE_REGEX } from '../traffic-source.rules';
import { TrafficSource } from '../traffic-source.entity';

/** Kodni havolaga mos shaklga keltiradi (kichik harf, chiziqcha). */
const toSourceCode = () =>
  Transform(({ value }) =>
    typeof value === 'string'
      ? value
          .trim()
          .toLowerCase()
          .replace(/[\s_]+/g, '-')
      : value,
  );

export class CreateTrafficSourceDto {
  @ApiProperty({
    example: 'instagram-dekabr',
    description: 'Havoladagi kod: kichik harf, raqam va chiziqcha (2–32 belgi)',
  })
  @IsString()
  @toSourceCode()
  @Matches(SOURCE_CODE_REGEX, { message: 'traffic.invalid_code' })
  code: string;

  @ApiProperty({ example: 'Instagram — dekabr aksiyasi' })
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name: string;

  @ApiPropertyOptional({
    description: 'Havolaga ulangan promokod id’si — ilova kodni tayyor taklif qiladi',
    nullable: true,
  })
  @IsOptional()
  @IsUUID()
  promoCodeId?: string | null;

  @ApiPropertyOptional({ description: 'Ichki izoh', nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  note?: string | null;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateTrafficSourceDto extends PartialType(CreateTrafficSourceDto) {}

export class AdminTrafficSourceFilterDto extends PaginationDto {
  @ApiPropertyOptional({ description: '`code`, `name` va `note` bo‘yicha' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  declare search?: string;

  @ApiPropertyOptional({ description: 'Faqat faol yoki faqat o‘chirilgan kampaniyalar' })
  @IsOptional()
  @Transform(parseQueryBool)
  @IsBoolean()
  isActive?: boolean;
}

/** Kampaniya ko'rsatkichlari — `users` va to'lovlardan hisoblanadi. */
export interface TrafficSourceCounters {
  usersCount: number;
  payingUsersCount: number;
  revenueSom: number;
}

export class TrafficSourceDto {
  @ApiProperty() id: string;
  @ApiProperty() code: string;
  @ApiProperty() name: string;
  @ApiProperty({ nullable: true }) promoCodeId: string | null;
  @ApiProperty({ nullable: true }) note: string | null;
  @ApiProperty() isActive: boolean;

  @ApiProperty({
    example: 'https://falaqnashr.uz/ochish?manba=instagram-dekabr&utm_source=instagram-dekabr',
    description:
      'Ulashish uchun tayyor havola. `/ochish` sahifasi allaqachon universal havola ' +
      '(QR-DEEPLINK-SPEC.md), shuning uchun ilova va AASA o‘zgarishi kerak emas.',
  })
  link: string;

  @ApiProperty({ description: 'Shu manbadan ro‘yxatdan o‘tganlar soni' })
  usersCount: number;

  @ApiProperty({ description: 'Ulardan kamida bir marta to‘lov qilganlar' })
  payingUsersCount: number;

  @ApiProperty({ description: 'Shu manbadan tushgan jami summa (so‘m)' })
  revenueSom: number;

  @ApiProperty() createdAt: Date;
  @ApiProperty() updatedAt: Date;

  static from(
    source: TrafficSource,
    link: string,
    counters: TrafficSourceCounters,
  ): TrafficSourceDto {
    return {
      id: source.id,
      code: source.code,
      name: source.name,
      promoCodeId: source.promoCodeId,
      note: source.note,
      isActive: source.isActive,
      link,
      usersCount: counters.usersCount,
      payingUsersCount: counters.payingUsersCount,
      revenueSom: counters.revenueSom,
      createdAt: source.createdAt,
      updatedAt: source.updatedAt,
    };
  }
}
