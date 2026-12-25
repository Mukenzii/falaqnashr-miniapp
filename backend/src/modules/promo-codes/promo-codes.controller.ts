import { Body, Controller, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '@common/decorators';
import { ApiOkData } from '@common/swagger';
import { PromoCodesService } from './promo-codes.service';
import { PromoValidationDto, ValidatePromoCodeDto } from './dto/promo-code.dto';

/** Promokodni tekshirish — ilova (BACKEND_API §3.31). */
@ApiTags('promo-codes')
@ApiBearerAuth('access-token')
@Controller('promo-codes')
export class PromoCodesController {
  constructor(private readonly promos: PromoCodesService) {}

  @ApiOperation({
    summary: 'Promokodni tekshirish',
    description:
      '`planId` yoki `bookId` — **bittasi** majburiy. Yozmaydi: faqat ' +
      'chegirmani hisoblab beradi. Xatolar `400` bilan aniq sabab qaytaradi.',
  })
  @ApiOkData(PromoValidationDto)
  // Endpoint "kod bormi" degan savolga javob beradi, ya'ni taxmin
  // qilish uchun orakul. Global chegara (100/min) qisqa kodlarni
  // izlashga yetarli bo'lardi — loyihadagi naqsh bo'yicha (OTP,
  // obunani tiklash) aniq cheklov qo'yiladi.
  @Throttle({ default: { limit: 15, ttl: 60_000 } })
  @Post('validate')
  validate(@CurrentUser('id') userId: string, @Body() dto: ValidatePromoCodeDto) {
    return this.promos.validate(userId, dto);
  }
}
