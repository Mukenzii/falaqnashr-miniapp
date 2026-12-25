import { Body, Controller, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '@common/decorators';
import { ApiOkData } from '@common/swagger';
import { PaymePayService } from './payme-pay.service';
import { PaymePayResultDto, PayWithCardDto } from './dto/payme-pay.dto';

/**
 * Saqlangan karta bilan to'lov — ilovadan chiqmasdan.
 *
 * Checkout sahifasi (`POST /payments/payme/checkout`) o'z o'rnida
 * qoladi: kartani saqlamagan yoki boshqa usulni tanlagan foydalanuvchi
 * uchun. To'lov natijasini kuzatish **ikki yo'lda ham bir xil**
 * endpoint orqali: `GET /payments/payme/orders/:type/:orderId/status`.
 */
@ApiTags('payme')
@ApiBearerAuth('access-token')
@Controller('payments/payme')
export class PaymePayController {
  constructor(private readonly pay: PaymePayService) {}

  @ApiOperation({
    summary: "Saqlangan karta bilan to'lash",
    description:
      "Summa **serverda** buyurtmadan olinadi. Idempotent: takroriy so'rov yangi chek " +
      'yaratmaydi, mavjud chek holatini qaytaradi.\n\n' +
      '`isPending: true` — natija hali ma`lum emas (pul yechilayotgan bo`lishi mumkin): ' +
      'muvaffaqiyat ham, xato ham ko`rsatmang, buyurtma holatini polling qiling.\n\n' +
      "Xato kodlari: `PAYME_CARD_REQUIRED` (saqlangan karta yo'q), " +
      '`PAYME_CARD_NOT_RECURRENT`, `PAYME_PAYMENT_DECLINED` (402 — boshqa karta taklif qiling).',
  })
  @ApiOkData(PaymePayResultDto)
  // Har chaqiruv Payme'ga ikki tashqi so'rov yuboradi va pul yechadi.
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('pay')
  charge(
    @CurrentUser('id') userId: string,
    @Body() dto: PayWithCardDto,
  ): Promise<PaymePayResultDto> {
    return this.pay.pay(userId, dto);
  }
}
