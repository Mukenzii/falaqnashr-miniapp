import { BadRequestException, Body, Controller, Patch } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '@common/decorators';
import { ApiOkData } from '@common/swagger';
import { SubscriptionsService } from '@modules/subscriptions/subscriptions.service';
import { SubscriptionDto } from '@modules/subscriptions/dto/subscription.dto';
import { PaymeCardsService } from './payme-cards.service';
import { SetAutoRenewDto } from './dto/auto-renew.dto';

/**
 * Obunani avtomatik yangilashni boshqarish.
 *
 * Nega Payme modulida: yoqish uchun **karta** kerak, kartalar esa shu
 * modulda. `SubscriptionsModule` ichiga qo'yish aylanma bog'liqlik
 * yasardi (`PaymeModule` → `SubscriptionsModule`). URL esa obuna
 * shartnomasiga tegishli, shuning uchun `/subscriptions/...` da qoladi —
 * tiklash endpointi bilan bir xil yechim.
 */
@ApiTags('subscriptions')
@ApiBearerAuth('access-token')
@Controller('subscriptions')
export class AutoRenewController {
  constructor(
    private readonly subscriptions: SubscriptionsService,
    private readonly cards: PaymeCardsService,
  ) {}

  @ApiOperation({
    summary: 'Avtomatik yangilashni yoqish/o`chirish',
    description:
      'Yoqilganda muddat tugagan kuni saqlangan kartadan **joriy** tarif narxi ' +
      'yechiladi. Karta berilmasa standart karta olinadi; saqlangan karta bo`lmasa ' +
      '`PAYME_CARD_REQUIRED` (400).\n\n' +
      'Bayroq hozir amal qilayotgan **to`langan** obunaga qo`yiladi (sovg`a va ' +
      'sovrin obunalariga emas). O`chirish `POST /subscriptions/cancel` bilan ham ishlaydi.',
  })
  @ApiOkData(SubscriptionDto)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Patch('me/auto-renew')
  async setAutoRenew(
    @CurrentUser('id') userId: string,
    @Body() dto: SetAutoRenewDto,
  ): Promise<SubscriptionDto> {
    // O'chirishda karta kerak emas — foydalanuvchi kartasini o'chirib
    // yuborgandan keyin ham bayroqni o'chira olishi kerak.
    const cardId = dto.enabled ? await this.resolveCardId(userId, dto.cardId) : null;
    return this.subscriptions.setAutoRenew(userId, dto.enabled, cardId);
  }

  /**
   * Kartani tanlaydi va **yoqishga yaroqliligini** tekshiradi:
   * egalik (`findOwned`) va takroriy to'lovga ruxsat (`isRecurrent`).
   * Tekshiruv shu yerda bo'ladi, aks holda muddat tugagan kuni
   * "karta yaramaydi" deb bilib qolardik.
   */
  private async resolveCardId(userId: string, cardId?: string): Promise<string> {
    const card = cardId
      ? await this.cards.findOwned(userId, cardId)
      : await this.cards.findDefault(userId);

    if (!card) {
      throw new BadRequestException({
        code: 'PAYME_CARD_REQUIRED',
        message: 'payme.card_required',
      });
    }
    if (!card.isRecurrent) {
      throw new BadRequestException({
        code: 'PAYME_CARD_NOT_RECURRENT',
        message: 'payme.card_not_recurrent',
      });
    }
    return card.id;
  }
}
