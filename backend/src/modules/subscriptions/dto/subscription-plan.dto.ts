import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { LocalizedTextDto } from '@common/localization';
import { BaseResponseDto } from '@common/swagger';
import { BookFormat } from '@modules/catalog/books/book-format.enum';
import { SubscriptionTier } from '../subscription-tier.enum';
import { INTRO_WINDOW_MAX_HOURS } from '../plan-pricing';

/** Tarif kartasidagi bitta afzallik (sarlavha + ixtiyoriy izoh). */
export class PlanFeatureDto {
  @ApiProperty({ type: LocalizedTextDto, description: 'Qalin sarlavha' })
  @ValidateNested()
  @Type(() => LocalizedTextDto)
  title: LocalizedTextDto;

  @ApiPropertyOptional({ type: LocalizedTextDto, description: 'Ostidagi izoh' })
  @IsOptional()
  @ValidateNested()
  @Type(() => LocalizedTextDto)
  subtitle?: LocalizedTextDto;
}

/** Obuna tarifini yaratish (admin). */
export class CreatePlanDto {
  @ApiProperty({ type: LocalizedTextDto })
  @ValidateNested()
  @Type(() => LocalizedTextDto)
  name: LocalizedTextDto;

  @ApiPropertyOptional({ type: LocalizedTextDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => LocalizedTextDto)
  description?: LocalizedTextDto;

  @ApiProperty({ description: 'Narx, UZS', example: 30000 })
  @IsInt()
  @Min(0)
  price: number;

  @ApiPropertyOptional({
    description:
      "Chegirmagacha bo'lgan narx, UZS. Ilovada ustidan chizilgan holda " +
      "ko'rinadi. `price`dan katta bo'lishi shart; chegirma bo'lmasa yubormang.",
    example: 359988,
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  oldPrice?: number;

  @ApiProperty({ description: 'Muddat, kun', example: 30 })
  @IsInt()
  @Min(1)
  periodDays: number;

  @ApiPropertyOptional({
    enum: BookFormat,
    isArray: true,
    description:
      "Tarif qamraydigan formatlar. Berilmasa — ikkalasi (to'liq obuna). " +
      'Masalan faqat audio tarif uchun: ["AUDIO"]',
    example: [BookFormat.AUDIO, BookFormat.EBOOK],
  })
  @IsOptional()
  @IsArray()
  @ArrayNotEmpty()
  @ArrayUnique()
  @IsEnum(BookFormat, { each: true })
  formats?: BookFormat[];

  @ApiPropertyOptional({
    type: [PlanFeatureDto],
    description:
      "Kartada ko'rsatiladigan afzalliklar. Berilsa butun ro'yxat almashadi " +
      '(qisman yangilanmaydi). Maksimal 10 ta.',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => PlanFeatureDto)
  features?: PlanFeatureDto[];

  @ApiPropertyOptional({
    description: 'Fiskalizatsiya (Payme soliq cheki): MXIK/ИКПУ kodi (tasnif.soliq.uz)',
    example: '10305001001000000',
  })
  @IsOptional()
  @IsString()
  mxikCode?: string;

  @ApiPropertyOptional({
    description: "Fiskalizatsiya: o'lchov birligi package_code (MXIK'ga bog'liq)",
    example: '1234567',
  })
  @IsOptional()
  @IsString()
  packageCode?: string;

  @ApiPropertyOptional({ description: "Fiskalizatsiya: QQS foizi (QQS'siz — 0)", example: 12 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100)
  vatPercent?: number;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  sortOrder?: number;

  // `null` — "o'chirish" (PATCH): shuning uchun `IsOptional` emas,
  // `ValidateIf` — `undefined` ham, `null` ham tekshiruvdan o'tadi.

  @ApiPropertyOptional({
    nullable: true,
    description:
      "Kirish narxi, UZS — ro'yxatdan o'tgandan keyingi oynada (`introWindowHours`). " +
      '`price` dan kichik bo‘lishi va `introWindowHours` bilan birga berilishi shart. ' +
      'Faqat birinchi pulli obunaga. `null` — o‘chirish.',
    example: 159999,
  })
  @ValidateIf((_, v) => v !== undefined && v !== null)
  @IsInt()
  @Min(1)
  introPrice?: number | null;

  @ApiPropertyOptional({
    nullable: true,
    description: `Kirish narxi oynasi, soat (72 = 3 kun), 1–${INTRO_WINDOW_MAX_HOURS}`,
    example: 72,
  })
  @ValidateIf((_, v) => v !== undefined && v !== null)
  @IsInt()
  @Min(1)
  @Max(INTRO_WINDOW_MAX_HOURS)
  introWindowHours?: number | null;

  @ApiPropertyOptional({
    nullable: true,
    description:
      'Sotuvdan olinganda o‘rnini bosuvchi tarif: shu tarifdagi obunalarning ' +
      'avtomatik yangilanishi voris tarifda (uning narxida) davom etadi. ' +
      '`null` — vorissiz (yangilash to‘xtaydi).',
  })
  @ValidateIf((_, v) => v !== undefined && v !== null)
  @IsUUID()
  successorPlanId?: string | null;
}

/** Obuna tarifini yangilash (admin) — barcha maydon ixtiyoriy. */
export class UpdatePlanDto extends PartialType(CreatePlanDto) {}

/** Tarif javobi (Swagger hujjati). `name`/`description` to'liq LocalizedText. */
export class PlanDto extends BaseResponseDto {
  @ApiProperty({ type: LocalizedTextDto })
  name: LocalizedTextDto;

  @ApiPropertyOptional({ type: LocalizedTextDto, nullable: true })
  description: LocalizedTextDto | null;

  @ApiProperty({ description: 'Narx, UZS' })
  price: number;

  @ApiPropertyOptional({ nullable: true, description: "Chegirmagacha bo'lgan narx" })
  oldPrice: number | null;

  @ApiPropertyOptional({
    nullable: true,
    description: 'Chegirma foizi — `oldPrice` va `price` dan hisoblanadi',
    example: 31,
  })
  discountPercent: number | null;

  @ApiProperty({ description: 'Muddat, kun' })
  periodDays: number;

  @ApiProperty({
    enum: BookFormat,
    isArray: true,
    description: 'Tarif qamraydigan formatlar',
  })
  formats: BookFormat[];

  @ApiProperty({ type: [PlanFeatureDto], description: 'Karta afzalliklari' })
  features: PlanFeatureDto[];

  @ApiPropertyOptional({ nullable: true, description: 'Tarif ikonkasi (URL)' })
  iconUrl: string | null;

  @ApiPropertyOptional({
    enum: SubscriptionTier,
    nullable: true,
    description: "Daraja (ko'rinish uchun; kirish huquqini `formats` hal qiladi)",
  })
  tier: SubscriptionTier | null;

  @ApiPropertyOptional({ nullable: true, description: 'Muddat oyda (1/3/12)', example: 3 })
  periodMonths: number | null;

  @ApiPropertyOptional({ type: LocalizedTextDto, nullable: true, description: '"Eng foydali"' })
  badge: LocalizedTextDto | null;

  @ApiProperty({ description: "Tariflar ro'yxatida ajratib ko'rsatiladimi" })
  isRecommended: boolean;

  @ApiProperty()
  isActive: boolean;

  @ApiProperty()
  sortOrder: number;

  @ApiPropertyOptional({
    nullable: true,
    description:
      'Kirish narxi. Ommaviy ro‘yxatda — **faqat shu foydalanuvchiga hozir amal qilsa** ' +
      '(token bilan so‘ralganda, oyna ichida, hali pulli obuna olmagan); aks holda `null`.',
    example: 159999,
  })
  introPrice: number | null;

  @ApiPropertyOptional({
    nullable: true,
    description:
      'Kirish narxi tugaydigan payt (ommaviy ro‘yxatda). Ilova sanoq ko‘rsatadi: ' +
      '"chegirma 2 kun 5 soatdan keyin tugaydi".',
    example: '2026-12-15T09:30:00.000Z',
  })
  introEndsAt?: Date | null;

  @ApiPropertyOptional({ nullable: true, description: 'Kirish narxi oynasi, soat (adminka)' })
  introWindowHours: number | null;

  @ApiPropertyOptional({ nullable: true, description: 'Voris tarif id’si (adminka)' })
  successorPlanId: string | null;
}
