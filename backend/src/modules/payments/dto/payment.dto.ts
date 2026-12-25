import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsEnum, IsOptional } from 'class-validator';
import { LocalizedTextDto } from '@common/localization';
import { PaginationDto } from '@common/dto';
import { BookFormat } from '@modules/catalog/books/book-format.enum';
import { SubscriptionTier } from '@modules/subscriptions/subscription-tier.enum';
import { PaymentHistoryStatus, PaymentKind, PaymentMethod } from '../payment-history.enum';

/** `GET /payments/me?type=` filtri. */
export enum PaymentTypeFilter {
  ALL = 'all',
  SUBSCRIPTION = 'subscription',
  BOOK = 'book',
}

/**
 * `GET /payments/me` so'rov parametrlari.
 *
 * `PaginationDto` dan `search` ham meros bo'lib keladi va ishlatilmaydi.
 * Uni `OmitType` bilan olib tashlamang: `OmitType` faqat metadata'ni
 * ko'chiradi va prototipdagi `skip` getterini yo'qotadi — natijada
 * `skip: undefined` bo'lib, sahifalash jimgina buziladi (har sahifada
 * birinchi sahifa qaytadi).
 */
export class PaymentsFilterDto extends PaginationDto {
  @ApiPropertyOptional({
    enum: PaymentTypeFilter,
    default: PaymentTypeFilter.ALL,
    description: 'Ilovadagi "Barchasi | Obunalar | Kitoblar" filtri',
  })
  @IsOptional()
  @IsEnum(PaymentTypeFilter)
  @Type(() => String)
  type: PaymentTypeFilter = PaymentTypeFilter.ALL;
}

/**
 * To'lov tarixidagi bitta yozuv (§3.32).
 *
 * Yozuv birligi — **Payme tranzaksiyasi**, buyurtma emas: bitta tarifga
 * bir necha marta urinilgan bo'lsa, ilova ularni alohida ko'rsatadi
 * ("Gold · 1 oy obuna … O'tmadi" va keyin muvaffaqiyatlisi).
 */
export class PaymentListItemDto {
  @ApiProperty({ description: "To'lov id (GET /payments/:id uchun)" })
  id: string;

  @ApiProperty({ enum: PaymentKind })
  kind: PaymentKind;

  @ApiProperty({
    type: LocalizedTextDto,
    description: 'Obuna uchun tarif nomi, kitob uchun kitob nomi',
  })
  title: LocalizedTextDto;

  @ApiProperty({ description: "Haqiqatda to'langan summa, UZS" })
  amount: number;

  @ApiProperty({ description: 'Chegirmagacha summa, UZS' })
  originalAmount: number;

  @ApiProperty({ description: 'Chegirma summasi, UZS' })
  discountAmount: number;

  @ApiProperty({ example: 'UZS' })
  currency: string;

  @ApiProperty({ enum: PaymentHistoryStatus })
  status: PaymentHistoryStatus;

  @ApiProperty({ enum: PaymentMethod })
  paymentMethod: PaymentMethod;

  @ApiProperty({ description: "To'lov boshlangan vaqt" })
  createdAt: Date;

  // ── Obuna uchun ───────────────────────────────────────────────────────
  @ApiPropertyOptional({ nullable: true })
  planId?: string | null;

  @ApiPropertyOptional({ enum: SubscriptionTier, nullable: true })
  tier?: SubscriptionTier | null;

  @ApiPropertyOptional({ nullable: true, description: 'Muddat kunda (ilovada "+30 kun")' })
  periodDays?: number | null;

  @ApiPropertyOptional({ nullable: true, description: 'Muddat oyda (1/3/12)' })
  periodMonths?: number | null;

  @ApiPropertyOptional({ nullable: true, description: 'Obuna boshlanishi' })
  validFrom?: Date | null;

  @ApiPropertyOptional({ nullable: true, description: 'Obuna tugashi' })
  validTo?: Date | null;

  // ── Kitob uchun ───────────────────────────────────────────────────────
  @ApiPropertyOptional({ nullable: true })
  bookId?: string | null;

  @ApiPropertyOptional({ nullable: true })
  coverUrl?: string | null;

  @ApiPropertyOptional({
    enum: BookFormat,
    isArray: true,
    description: 'Kitobning mavjud formatlari — ilovada "E-kitob + Audio"',
  })
  formats?: BookFormat[];
}

/** Chek egasining ma'lumoti. Telefon har doim niqoblangan. */
export class PaymentAccountDto {
  @ApiPropertyOptional({ nullable: true })
  fullName: string | null;

  @ApiPropertyOptional({ nullable: true, example: '+998 •• ••• •• ••' })
  phoneMasked: string | null;
}

/** `GET /payments/:id` — chek (§3.32 V2Receipt). */
export class PaymentDetailDto extends PaymentListItemDto {
  @ApiProperty({ example: 'FN-270823-00418' })
  transactionId: string;

  @ApiProperty({ type: PaymentAccountDto })
  account: PaymentAccountDto;

  @ApiPropertyOptional({
    nullable: true,
    description: "Qo'llanilgan promokod. Promokodlar hali yo'q — doim null.",
  })
  promoCode: string | null;

  @ApiProperty({ description: "Jami to'langan (chekdagi yakuniy qator)" })
  total: number;
}
