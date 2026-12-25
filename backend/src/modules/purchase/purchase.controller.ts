import { Body, Controller, Get, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser, ResponseMessage } from '@common/decorators';
import { NonProductionGuard } from '@common/guards';
import { ApiOkData } from '@common/swagger';
import { PurchaseService } from './purchase.service';
import { CreatePurchaseDto, PurchaseDto } from './dto/purchase.dto';

@ApiTags('purchases')
@ApiBearerAuth('access-token')
@Controller('purchases')
export class PurchaseController {
  constructor(private readonly purchases: PurchaseService) {}

  @ApiOperation({ summary: 'Kitob sotib olishni boshlash (PENDING)' })
  @ApiOkData(PurchaseDto)
  @Post()
  @ResponseMessage('common.created')
  create(@CurrentUser('id') userId: string, @Body() dto: CreatePurchaseDto) {
    return this.purchases.create(userId, dto);
  }

  @ApiOperation({
    summary: "Mock to'lovni tasdiqlash — FAQAT dev/CI uchun",
    description:
      'Productionda 404. `MockPaymentProvider` har doim muvaffaqiyat qaytaradi, ' +
      'shuning uchun bu marshrut ochiq qolsa istalgan foydalanuvchi kitobni tekin ' +
      "ola olardi. Haqiqiy to'lov: POST /payments/payme/checkout.",
  })
  @ApiOkData(PurchaseDto)
  @UseGuards(NonProductionGuard)
  @Post(':id/confirm')
  confirm(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.purchases.confirm(userId, id);
  }

  @ApiOperation({ summary: 'Mening xaridlarim' })
  @ApiOkData(PurchaseDto, { isArray: true })
  @Get('me')
  listMine(@CurrentUser('id') userId: string) {
    return this.purchases.listMine(userId);
  }
}
