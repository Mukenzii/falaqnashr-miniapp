import { ForbiddenException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PurchaseService } from '@modules/purchase/purchase.service';
import { SubscriptionsService } from '@modules/subscriptions/subscriptions.service';
import { GiftsService } from '@modules/gifts/gifts.service';
import { GiftStatus } from '@modules/gifts/gift-status.enum';
import { AcornLedgerService } from '@modules/gamification/acorn-ledger.service';
import { subscriptionAcornsKey } from '@modules/gamification/subscription-acorns.service';
import { PaymeOrderService, paidStatusFor } from './payme-order.service';
import { PaymeOrderType } from './payme-order-type.enum';
import { TIYIN_PER_SOM } from './payme.constants';

/**
 * Mijoz uchun Payme checkout (to'lov sahifasi) URL'ini quradi. Buyurtma egaligi
 * (foydalanuvchi o'ziniki) va PENDING holati tekshiriladi. Payme kassa
 * sozlanmagan bo'lsa 503.
 */
@Injectable()
export class PaymeCheckoutService {
  private readonly merchantId?: string;
  private readonly checkoutUrl: string;
  private readonly returnUrl?: string;

  constructor(
    config: ConfigService,
    private readonly purchases: PurchaseService,
    private readonly subscriptions: SubscriptionsService,
    private readonly ledger: AcornLedgerService,
    private readonly orders: PaymeOrderService,
    private readonly gifts: GiftsService,
  ) {
    this.merchantId = config.get<string>('payme.merchantId') || undefined;
    this.checkoutUrl = config.get<string>('payme.checkoutUrl') ?? 'https://checkout.paycom.uz';
    this.returnUrl = config.get<string>('payme.returnUrl') || undefined;
  }

  /**
   * Foydalanuvchining PENDING buyurtmasi uchun checkout URL. Buyurtma boshqa
   * foydalanuvchiniki bo'lsa 403; to'langan/mavjud bo'lmasa 400/404.
   */
  async buildCheckoutUrl(userId: string, type: PaymeOrderType, orderId: string): Promise<string> {
    if (!this.merchantId) {
      throw new ServiceUnavailableException('payme.not_configured');
    }

    const amountSom = await this.resolveOwnedPendingAmount(userId, type, orderId);
    const amountTiyin = amountSom * TIYIN_PER_SOM;

    const parts = [
      `m=${this.merchantId}`,
      `ac.order_id=${orderId}`,
      `ac.type=${type}`,
      `a=${amountTiyin}`,
      'l=uz',
    ];
    if (this.returnUrl) {
      parts.push(`c=${this.returnUrl}`);
    }

    const encoded = Buffer.from(parts.join(';'), 'utf8').toString('base64');
    return `${this.checkoutUrl}/${encoded}`;
  }

  /**
   * Mijoz polling uchun: foydalanuvchining buyurtma holati va to'langanligi.
   * Boshqa foydalanuvchiniki yoki mavjud bo'lmasa 403.
   */
  async getOwnedOrderStatus(
    userId: string,
    type: PaymeOrderType,
    orderId: string,
  ): Promise<{ status: string; isPaid: boolean; acornsAwarded: number }> {
    const info =
      type === PaymeOrderType.BOOK
        ? await this.purchases.getPaymentInfo(orderId)
        : type === PaymeOrderType.GIFT
          ? await this.gifts.getPaymentInfo(orderId)
          : await this.subscriptions.getPaymentInfo(orderId);

    if (!info || info.userId !== userId) {
      throw new ForbiddenException('payme.order_not_found');
    }

    // Sovg'a qabul qilingan bo'lsa ham (`REDEEMED`) — u to'langan.
    const isPaid =
      info.status === paidStatusFor(type) ||
      (type === PaymeOrderType.GIFT && info.status === GiftStatus.REDEEMED);

    // `acornsAwarded` — muvaffaqiyat ekranidagi "+100 yong'oq" (§6).
    // Ilova uni o'zida yozib qo'ymasligi kerak: miqdor
    // `earnRules.SUBSCRIPTION_PURCHASED` dan va admin uni
    // o'zgartiradi. Mukofot navbat orqali beriladi (aylanma import
    // bo'lmasligi uchun), ya'ni to'lovdan keyingi birinchi
    // so'rovda hali `0` bo'lishi mumkin — ilova polling qiladi.
    // Kitob xaridiga qoida yo'q, shuning uchun u doim 0.
    const acornsAwarded =
      isPaid && type === PaymeOrderType.SUBSCRIPTION
        ? await this.ledger.awardedAmount(subscriptionAcornsKey(orderId))
        : 0;

    return { status: info.status, isPaid, acornsAwarded };
  }

  /**
   * Buyurtmani topadi, egaligini va `PENDING` holatini tekshiradi, summani
   * (so'm) qaytaradi.
   *
   * Tekshiruvning o'zi `PaymeOrderService` da — saqlangan karta bilan
   * to'lov yo'li ham aynan shu yerdan o'tadi, ya'ni egalik va Q11
   * qoidasi **bir joyda** yashaydi.
   */
  private async resolveOwnedPendingAmount(
    userId: string,
    type: PaymeOrderType,
    orderId: string,
  ): Promise<number> {
    const order = await this.orders.resolveOwnedPendingOrder(userId, type, orderId);
    return order.amountSom;
  }
}
