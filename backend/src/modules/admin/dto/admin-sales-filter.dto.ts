import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional } from 'class-validator';
import { PaginationDto } from '@common/dto';

export enum SalesFilterType {
  BOOK = 'book',
  SUBSCRIPTION = 'subscription',
}

/**
 * Obuna qatorlarini qanday saralash (`type=subscription` uchun).
 *
 * Default `PAYMENT`: "Sotuvlar" ro'yxati — pul tushgan yozuvlar ro'yxati.
 * Admin qo'lda bergan obuna va gamifikatsiya sovg'asi sotuv emas, shuning
 * uchun ular alohida so'ralmasa ko'rinmaydi.
 */
export enum SalesFilterSource {
  /** Faqat to'langan obunalar (default). */
  PAYMENT = 'payment',
  /** Faqat to'lovsiz berilganlar: admin sovg'asi, mukofot, sovrin, sinov. */
  GIFT = 'gift',
  /** Hammasi — qanday paydo bo'lganidan qat'i nazar. */
  ALL = 'all',
}

export class AdminSalesFilterDto extends PaginationDto {
  @ApiPropertyOptional({ enum: SalesFilterType, description: 'Sotuv turi (default: book)' })
  @IsOptional()
  @IsEnum(SalesFilterType)
  type?: SalesFilterType;

  @ApiPropertyOptional({
    enum: SalesFilterSource,
    default: SalesFilterSource.PAYMENT,
    description:
      "Faqat `type=subscription` uchun: payment (default, pul tushganlari) | gift (to'lovsiz berilganlari) | all",
  })
  @IsOptional()
  @IsEnum(SalesFilterSource)
  source: SalesFilterSource = SalesFilterSource.PAYMENT;
}
