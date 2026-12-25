import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, IsUUID, Matches, MaxLength } from 'class-validator';
import { Transform } from 'class-transformer';
import { LocalizedText } from '@common/localization';
import { UZ_PHONE_REGEX } from '@modules/auth/dto/request-otp.dto';
import { GiftStatus } from '../gift-status.enum';

/** `POST /gifts` — sovg'a obunasini boshlash (keyin Payme `type: gift`). */
export class CreateGiftDto {
  @ApiProperty({ description: 'Sovg‘a qilinadigan tarif (faol)' })
  @IsUUID()
  planId: string;

  @ApiPropertyOptional({
    description:
      'Oluvchi telefoni. Berilsa — faqat shu raqamli akkaunt qabul qiladi va unga bildirishnoma ' +
      'boradi (ro‘yxatdan o‘tgan bo‘lsa). Berilmasa — havolasi bor har kim.',
    example: '+998901234567',
  })
  @IsOptional()
  @Matches(UZ_PHONE_REGEX, { message: 'recipientPhone: +998XXXXXXXXX ko‘rinishida' })
  recipientPhone?: string;

  @ApiPropertyOptional({ description: 'Tabrik matni', maxLength: 200 })
  @IsOptional()
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() || undefined : value))
  @MaxLength(200)
  message?: string;
}

/** `POST /gifts/redeem` */
export class RedeemGiftDto {
  @ApiProperty({ example: 'K7QM-2XRP-9HTA', description: 'Defis va registr ahamiyatsiz' })
  @IsString()
  @MaxLength(32)
  code: string;
}

/** Sovg'a tarifining qisqa ko'rinishi. */
export class GiftPlanDto {
  @ApiProperty()
  id: string;

  @ApiProperty({ description: 'Tarif nomi (to‘liq LocalizedText)' })
  name: LocalizedText;

  @ApiProperty()
  periodDays: number;

  @ApiPropertyOptional({ nullable: true })
  periodMonths: number | null;
}

/** Xaridor ko'radigan sovg'a (`POST /gifts`, `GET /gifts/sent`). */
export class SentGiftDto {
  @ApiProperty({ description: 'Payme checkout uchun `orderId` (`type: gift`)' })
  id: string;

  @ApiProperty({ enum: GiftStatus })
  status: GiftStatus;

  @ApiProperty({ description: 'Qabul qilish kodi — havola/xabar orqali ulashiladi' })
  code: string;

  @ApiProperty({ description: 'To‘lanadigan summa, so‘m' })
  amount: number;

  @ApiProperty({ type: GiftPlanDto })
  plan: GiftPlanDto;

  @ApiPropertyOptional({ nullable: true })
  recipientPhone: string | null;

  @ApiPropertyOptional({ nullable: true })
  message: string | null;

  @ApiPropertyOptional({ nullable: true })
  paidAt: Date | null;

  @ApiPropertyOptional({ nullable: true, description: 'Shu sanagacha qabul qilinmasa — kuyadi' })
  redeemBy: Date | null;

  @ApiPropertyOptional({ nullable: true })
  redeemedAt: Date | null;
}

/** Oluvchi ko'radigan holat. */
export enum GiftAvailability {
  AVAILABLE = 'AVAILABLE',
  REDEEMED = 'REDEEMED',
  EXPIRED = 'EXPIRED',
  REFUNDED = 'REFUNDED',
}

/** `GET /gifts/:code`, `GET /gifts/received` — oluvchi uchun. */
export class GiftPreviewDto {
  @ApiProperty()
  code: string;

  @ApiProperty({ enum: GiftAvailability })
  availability: GiftAvailability;

  @ApiProperty({
    description: 'Shu akkaunt qabul qila oladimi (telefon mos va sovg‘a ochiq)',
  })
  canRedeem: boolean;

  @ApiProperty({ type: GiftPlanDto })
  plan: GiftPlanDto;

  @ApiPropertyOptional({ nullable: true, description: 'Sovg‘a qilgan odamning ismi' })
  senderName: string | null;

  @ApiPropertyOptional({ nullable: true })
  message: string | null;

  @ApiPropertyOptional({ nullable: true })
  redeemBy: Date | null;
}

/** `POST /gifts/redeem` natijasi. */
export class RedeemGiftResultDto {
  @ApiProperty({ type: GiftPlanDto })
  plan: GiftPlanDto;

  @ApiProperty({ description: 'Sovg‘a davri boshlanishi (faol obuna bo‘lsa — uning oxiri)' })
  startsAt: Date;

  @ApiProperty()
  expiresAt: Date;
}
