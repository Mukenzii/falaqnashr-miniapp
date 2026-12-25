import { ApiProperty, ApiPropertyOptional, OmitType, PartialType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { PurchaseFormat } from '@modules/catalog/books/purchase-format.enum';
import { parseQueryBool } from '@common/dto/query-bool';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsISO8601,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { PaginationDto } from '@common/dto';
import { LocalizedText } from '@common/localization';
import { SubscriptionTier } from '@modules/subscriptions/subscription-tier.enum';
import {
  PromoAppliesTo,
  PromoRedemptionKind,
  PromoRedemptionStatus,
  PromoSource,
  PromoStatus,
  PromoType,
} from '../promo-code.enum';
import { PROMO_CODE_PATTERN } from '../promo-code.rules';

/** Katta harfga keltiradi: kod registrsiz unikal (§7.1). */
const toUpperCase = () =>
  Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value));

/**
 * Promokod maydonlari (§7.1).
 *
 * Tur bilan bog'liq chegaralar (PERCENT 1–100, FIXED ≥ 1) va
 * maydonlar orasidagi qoidalar service'da, `promoInputError` da —
 * ular yaratish, tahrirlash va generatsiyada bir xil bo'lishi
 * kerak.
 */
export class CreatePromoCodeDto {
  @ApiProperty({ example: 'FALAQ10', description: '4–20 belgi, katta harf va raqam' })
  @IsString()
  @toUpperCase()
  @Matches(PROMO_CODE_PATTERN, { message: 'promo.invalid_code' })
  code: string;

  @ApiProperty({ enum: PromoType })
  @IsEnum(PromoType)
  type: PromoType;

  @ApiProperty({ example: 10, description: 'PERCENT: 1–100; FIXED: so‘m' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  value: number;

  @ApiProperty({ enum: PromoAppliesTo })
  @IsEnum(PromoAppliesTo)
  appliesTo: PromoAppliesTo;

  @ApiPropertyOptional({ type: [String], description: 'Bo‘sh — barcha tariflar' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsUUID('4', { each: true })
  planIds?: string[];

  @ApiPropertyOptional({ enum: SubscriptionTier, isArray: true })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsEnum(SubscriptionTier, { each: true })
  tierCodes?: SubscriptionTier[];

  @ApiPropertyOptional({ nullable: true, example: '2026-09-30T00:00:00.000Z' })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsISO8601()
  validFrom?: string | null;

  @ApiPropertyOptional({ nullable: true, example: '2026-12-29T00:00:00.000Z' })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsISO8601()
  validUntil?: string | null;

  @ApiPropertyOptional({ nullable: true, example: 1000, description: '`null` — cheksiz' })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @Type(() => Number)
  @IsInt()
  @Min(1)
  maxRedemptions?: number | null;

  @ApiPropertyOptional({ nullable: true, example: 1, description: '`null` — cheksiz' })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @Type(() => Number)
  @IsInt()
  @Min(1)
  maxPerUser?: number | null;

  @ApiPropertyOptional({
    nullable: true,
    example: 120000,
    description:
      'Yakuniy narxning pastki chegarasi (so‘m). Chegirma qo‘llangandan keyin ' +
      'mijoz shundan kam to‘lamaydi. `null` — chegara yo‘q.',
  })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @Type(() => Number)
  @IsInt()
  @Min(0)
  minFinalAmount?: number | null;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  firstPurchaseOnly?: boolean;

  @ApiPropertyOptional({ nullable: true, description: 'Shaxsiy kod egasi' })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsUUID('4')
  ownerUserId?: string | null;

  @ApiPropertyOptional({ enum: PromoSource, default: PromoSource.MANUAL })
  @IsOptional()
  @IsEnum(PromoSource)
  source?: PromoSource;

  @ApiPropertyOptional({ nullable: true, maxLength: 300 })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @MaxLength(300)
  note?: string | null;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

/** `PATCH /admin/promo-codes/:id` — admin to'liq tanani yuboradi (§7.2). */
export class UpdatePromoCodeDto extends PartialType(CreatePromoCodeDto) {}

/**
 * `POST /admin/promo-codes/generate` (§7.3).
 *
 * `code` **olib tashlangan**: kodni server yaratadi. Meros qilib
 * olinsa, majburiy maydon bo'lib qolardi va hujjatdagi tana
 * `400 promo.invalid_code` bilan rad etilardi.
 */
export class GeneratePromoCodesDto extends OmitType(CreatePromoCodeDto, ['code'] as const) {
  @ApiProperty({ example: 50, minimum: 1, maximum: 1000 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000)
  count: number;

  @ApiPropertyOptional({ example: 'FALAQ', description: '0–10 belgi' })
  @IsOptional()
  @IsString()
  @toUpperCase()
  @Matches(/^[A-Z0-9]{0,10}$/, { message: 'promo.invalid_prefix' })
  prefix?: string;

  @ApiPropertyOptional({ example: 8, minimum: 4, maximum: 12, default: 8 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(4)
  @Max(12)
  length?: number;
}

/** `GET /admin/promo-codes` filtri. */
export class AdminPromoCodeFilterDto extends PaginationDto {
  @ApiPropertyOptional({ enum: PromoSource })
  @IsOptional()
  @IsEnum(PromoSource)
  source?: PromoSource;

  @ApiPropertyOptional({ description: 'Faqat faol/o‘chirilgan' })
  @IsOptional()
  // `obj[key]`, `value` emas — sababi `parseQueryBool` da
  // (`?isActive=false` filtrni teskarisiga aylantirardi).
  @Transform(({ obj, key }) => parseQueryBool(obj[key]))
  @IsBoolean()
  isActive?: boolean;
}

/** `POST /promo-codes/validate` (BACKEND_API §3.31). */
export class ValidatePromoCodeDto {
  @ApiProperty({ example: 'FALAQ10' })
  @IsString()
  @toUpperCase()
  @MaxLength(32)
  code: string;

  @ApiPropertyOptional({ description: 'Obuna tarifi — `bookId` bilan birga berilmaydi' })
  @IsOptional()
  @IsUUID('4')
  planId?: string;

  @ApiPropertyOptional({ description: 'Kitob — `planId` bilan birga berilmaydi' })
  @IsOptional()
  @IsUUID('4')
  bookId?: string;

  @ApiPropertyOptional({
    enum: PurchaseFormat,
    description: 'Kitob formati (B5); berilmasa `BOTH`. Chegirma shu format narxidan',
  })
  @IsOptional()
  @IsEnum(PurchaseFormat)
  format?: PurchaseFormat;
}

/** Promokod javobi (§7.1). */
export class PromoCodeDto {
  @ApiProperty() id: string;
  @ApiProperty() code: string;
  @ApiProperty({ enum: PromoType }) type: PromoType;
  @ApiProperty() value: number;
  @ApiProperty({ enum: PromoAppliesTo }) appliesTo: PromoAppliesTo;
  @ApiProperty({ type: [String] }) planIds: string[];
  @ApiProperty({ enum: SubscriptionTier, isArray: true }) tierCodes: SubscriptionTier[];
  @ApiProperty({ nullable: true }) validFrom: Date | null;
  @ApiProperty({ nullable: true }) validUntil: Date | null;
  @ApiProperty({ nullable: true }) maxRedemptions: number | null;
  @ApiProperty({ nullable: true }) maxPerUser: number | null;
  @ApiProperty({ nullable: true }) minFinalAmount: number | null;
  @ApiProperty() firstPurchaseOnly: boolean;
  @ApiProperty({ nullable: true }) ownerUserId: string | null;
  @ApiProperty({ enum: PromoSource }) source: PromoSource;
  @ApiProperty({ nullable: true }) note: string | null;
  @ApiProperty() isActive: boolean;

  /** `PAID` foydalanishlar soni — hisoblanadi. */
  @ApiProperty() redemptionsCount: number;
  /** `PAID` chegirmalar yig'indisi (so'm) — hisoblanadi. */
  @ApiProperty() totalDiscountAmount: number;
  /** Adminka chipi uchun hisoblangan holat. */
  @ApiProperty({ enum: PromoStatus }) status: PromoStatus;

  @ApiProperty() createdAt: Date;
  @ApiProperty() updatedAt: Date;
}

/** `POST /admin/promo-codes/generate` javobi. */
export class GeneratedPromoCodesDto {
  @ApiProperty({ example: 50 }) count: number;
  @ApiProperty({ type: [String] }) codes: string[];
}

/** `GET /admin/promo-codes/:id/redemptions` qatori (§7.4). */
export class PromoRedemptionDto {
  @ApiProperty() id: string;
  @ApiProperty() userId: string;
  @ApiProperty({ nullable: true }) userName: string | null;
  @ApiProperty({ nullable: true, description: 'Masklangan' }) userPhone: string | null;
  @ApiProperty({ enum: PromoRedemptionKind }) kind: PromoRedemptionKind;
  @ApiProperty({ nullable: true }) targetTitle: LocalizedText | string | null;
  @ApiProperty() orderAmount: number;
  @ApiProperty() discountAmount: number;
  @ApiProperty() finalAmount: number;
  @ApiProperty({ enum: PromoRedemptionStatus }) status: PromoRedemptionStatus;
  @ApiProperty({ nullable: true }) paymentId: string | null;
  @ApiProperty() redeemedAt: Date;
}

/** `POST /promo-codes/validate` javobi. */
export class PromoValidationDto {
  @ApiProperty({ example: true }) valid: boolean;
  @ApiProperty({ example: 10 }) discountPercent: number;
  @ApiProperty({ example: 30000 }) discountAmount: number;
  @ApiProperty({ example: 269999 }) finalPrice: number;
  @ApiProperty({ nullable: true }) expiresAt: Date | null;
}
