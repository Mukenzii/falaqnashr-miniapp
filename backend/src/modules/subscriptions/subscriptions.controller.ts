import { Body, Controller, Get, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { CurrentUser, Public, ResponseMessage } from '@common/decorators';
import { NonProductionGuard } from '@common/guards';
import { ApiOkData } from '@common/swagger';
import { SubscriptionsService } from './subscriptions.service';
import { PlanDto } from './dto/subscription-plan.dto';
import { SubscribeDto, SubscriptionDto } from './dto/subscription.dto';

@ApiTags('subscriptions')
@Controller('subscriptions')
export class SubscriptionsController {
  constructor(private readonly subscriptions: SubscriptionsService) {}

  @ApiOperation({
    summary: 'Faol tariflar (ommaviy)',
    description:
      'Token bilan so‘ralsa har tarifda shu foydalanuvchining kirish narxi bo‘ladi ' +
      '(`introPrice`, `introEndsAt`) — ro‘yxatdan o‘tgandan keyingi oynada va hali ' +
      'pulli obuna olmagan bo‘lsa. Tokensiz ikkalasi `null`.',
  })
  @ApiOkData(PlanDto, { isArray: true })
  @Public()
  @Get('plans')
  plans(@CurrentUser('id') userId?: string) {
    return this.subscriptions.listActivePlans(userId ?? null);
  }

  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: 'Mening obunalarim' })
  @ApiOkData(SubscriptionDto, { isArray: true })
  @Get('me')
  listMine(@CurrentUser('id') userId: string) {
    return this.subscriptions.listMine(userId);
  }

  @ApiBearerAuth('access-token')
  @ApiOperation({
    summary: "Obuna bo'lishni boshlash (PENDING)",
    description:
      'Tanlangan tarif foydalanuvchining hozirgi faol obunasiga hech narsa ' +
      "qo'shmasa (masalan Gold faol paytda Silver) — " +
      '`409 { code: "DOWNGRADE_NOT_ALLOWED" }`. Qoida `formats` bo\'yicha: ' +
      'uzaytirish (bir xil formatlar) va yuksaltirish ruxsat etiladi. ' +
      'Shu kod `POST /payments/payme/checkout` da ham qaytadi.',
  })
  @ApiResponse({ status: 409, description: 'DOWNGRADE_NOT_ALLOWED' })
  @ApiOkData(SubscriptionDto)
  @Post('subscribe')
  @ResponseMessage('common.created')
  subscribe(@CurrentUser('id') userId: string, @Body() dto: SubscribeDto) {
    return this.subscriptions.subscribe(userId, dto);
  }

  @ApiBearerAuth('access-token')
  @ApiOperation({
    summary: "Mock to'lovni tasdiqlash — FAQAT dev/CI uchun",
    description:
      'Productionda 404. `MockPaymentProvider` har doim muvaffaqiyat qaytaradi, ' +
      'shuning uchun bu marshrut ochiq qolsa istalgan foydalanuvchi tekin obuna ' +
      "ola olardi. Haqiqiy to'lov: POST /payments/payme/checkout.",
  })
  @ApiOkData(SubscriptionDto)
  @UseGuards(NonProductionGuard)
  @Post(':id/confirm')
  confirm(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.subscriptions.confirm(userId, id);
  }

  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: 'Obunani bekor qilish (muddat oxirigacha amal qiladi)' })
  @ApiOkData(SubscriptionDto)
  @Post('cancel')
  cancel(@CurrentUser('id') userId: string) {
    return this.subscriptions.cancel(userId);
  }
}
