import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '@common/decorators';
import { ApiOkData, ApiOkPaginated } from '@common/swagger';
import { PaymentsService } from './payments.service';
import { PaymentDetailDto, PaymentListItemDto, PaymentsFilterDto } from './dto/payment.dto';

/**
 * Xaridlar tarixi va chek (§3.32).
 *
 * Prefiks `payments` — `PaymeController` bilan bir xil, lekin marshrutlar
 * to'qnashmaydi: u yerda `payme/...` (uch va undan ko'p segment), bu yerda
 * ikki segment. `me` `:id` dan oldin e'lon qilingan.
 */
@ApiTags('payments')
@ApiBearerAuth('access-token')
@Controller('payments')
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  @ApiOperation({
    summary: "Mening to'lovlarim tarixi",
    description:
      "Obuna va kitob to'lovlari birgalikda, eng yangisi birinchi. Yakunlanmagan " +
      "to'lov (kassa yopilgan) ro'yxatda yo'q; sovg'a va sovrin obunalari ham " +
      "bu yerda ko'rinmaydi — ular to'lov emas.",
  })
  @ApiOkPaginated(PaymentListItemDto)
  @Get('me')
  listMine(@CurrentUser('id') userId: string, @Query() filter: PaymentsFilterDto) {
    return this.payments.listMine(userId, filter);
  }

  @ApiOperation({
    summary: "Chek — bitta to'lov tafsiloti",
    description: "Boshqa foydalanuvchining to'lovi 404 qaytaradi.",
  })
  @ApiOkData(PaymentDetailDto)
  @Get(':id')
  findOne(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.payments.findMine(userId, id);
  }
}
