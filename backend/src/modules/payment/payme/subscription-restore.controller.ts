import { Controller, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '@common/decorators';
import { ApiOkData } from '@common/swagger';
import { SubscriptionsService } from '@modules/subscriptions/subscriptions.service';
import { RestoreSubscriptionsDto } from '@modules/subscriptions/dto/subscription.dto';
import { PaymeReconcileService } from './payme-reconcile.service';

/**
 * Tiklash — foydalanuvchi "Obunani tiklash" tugmasini bosganda chaqiriladi.
 *
 * Nega Payme modulida: tiklash `payme_transactions` holatini buyurtmalar bilan
 * solishtiradi, ya'ni Payme bilan domen o'rtasidagi ishning davomi. `restore`
 * ni `SubscriptionsModule` ichiga qo'yish aylanma bog'liqlik hosil qilardi —
 * `PaymeModule` allaqachon `SubscriptionsModule` ni import qiladi. URL esa
 * mobil shartnomaga tegishli, shuning uchun `/subscriptions/restore` da
 * qoladi (§3.31).
 */
@ApiTags('subscriptions')
@Controller('subscriptions')
export class SubscriptionRestoreController {
  constructor(
    private readonly reconcile: PaymeReconcileService,
    private readonly subscriptions: SubscriptionsService,
  ) {}

  @ApiBearerAuth('access-token')
  @ApiOperation({
    summary: "To'langan, lekin faollashmagan obuna/xaridni tiklash",
    description:
      "Tanasi yo'q. Idempotent: tiklanadigan buyurtma qolmasa `restoredCount: 0` " +
      "qaytadi va hech narsa o'zgarmaydi. `items` — `GET /subscriptions/me` bilan bir xil.",
  })
  @ApiOkData(RestoreSubscriptionsDto)
  // Tiklash fulfillment'ni ishga tushiradi va buyurtmalarni skanerlaydi —
  // tugmani ketma-ket bosish bazani bo'shga yuklamasin.
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('restore')
  async restore(@CurrentUser('id') userId: string): Promise<RestoreSubscriptionsDto> {
    const restoredCount = await this.reconcile.restoreUserOrders(userId);
    // Tiklashdan **keyin** o'qiladi — javobda faollashgan obuna ko'rinsin.
    const items = await this.subscriptions.listMine(userId);
    return { items, restoredCount };
  }
}
