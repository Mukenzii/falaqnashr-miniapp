import { GiftsModule } from '@modules/gifts/gifts.module';
import { Module, OnModuleInit } from '@nestjs/common';
import { BullModule, InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { NOTIFICATIONS_QUEUE } from '@modules/notifications/notifications.constants';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PromoCodesModule } from '@modules/promo-codes/promo-codes.module';
import { PurchaseModule } from '@modules/purchase/purchase.module';
import { SubscriptionsModule } from '@modules/subscriptions/subscriptions.module';
import { GamificationModule } from '@modules/gamification/gamification.module';
import { PaymeTransaction } from './payme-transaction.entity';
import { PaymeCard } from './subscribe/payme-card.entity';
import { CardTokenCipher } from './subscribe/card-token.cipher';
import { PaymeSubscribeClient } from './subscribe/payme-subscribe.client';
import { PaymeCardsService } from './subscribe/payme-cards.service';
import { PaymeCardsController } from './subscribe/payme-cards.controller';
import { PaymeReceipt } from './subscribe/payme-receipt.entity';
import { PaymePayService } from './subscribe/payme-pay.service';
import { PaymePayController } from './subscribe/payme-pay.controller';
import { PaymeProcessor } from './subscribe/payme.processor';
import {
  PAYME_QUEUE,
  RENEWAL_SCAN_CRON,
  RENEWAL_SCAN_JOB,
  RENEWAL_SCAN_TZ,
} from './subscribe/payme-subscribe.queue';
import { SubscriptionRenewalService } from './subscribe/subscription-renewal.service';
import { AutoRenewController } from './subscribe/auto-renew.controller';
import { PaymeController } from './payme.controller';
import { PaymeMerchantService } from './payme-merchant.service';
import { PaymeOrderService } from './payme-order.service';
import { PaymeCheckoutService } from './payme-checkout.service';
import { PaymeReconcileService } from './payme-reconcile.service';
import { SubscriptionRestoreController } from './subscription-restore.controller';

/**
 * Payme moduli — ikki protokol:
 * - **Merchant API**: JSON-RPC webhook, checkout URL va holat polling.
 * - **Subscribe API** (`subscribe/`): saqlangan karta bilan ilova ichida
 *   to'lov va avtomatik yangilash. Bu yo'lda biz Payme'ga chiqamiz.
 *
 * Fulfillment uchun `PurchaseModule`/`SubscriptionsModule` servislaridan
 * foydalanadi (ular `PurchaseService`/`SubscriptionsService`ni export qiladi).
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([PaymeTransaction, PaymeCard, PaymeReceipt]),
    // Chek holatini so'rash ishi — `receipts.pay` javobi yo'qolsa
    // pul yechilib, buyurtma faollashmasdan qolib ketmasligi uchun.
    BullModule.registerQueue({ name: PAYME_QUEUE }),
    // Yangilash haqidagi xabarlar `TEMPLATE_SEND_JOB` orqali ketadi:
    // `NotificationsModule` ni import qilish aylanma bog'liqlik
    // yasardi (u ham obunaga bog'lanadi).
    BullModule.registerQueue({ name: NOTIFICATIONS_QUEUE }),
    PurchaseModule,
    SubscriptionsModule,
    // Sovg'a obunasi (B13) — Payme `type: gift` buyurtmalari.
    GiftsModule,
    // Bekor qilingan buyurtmaning promokodi bo'shatiladi
    // (`releasePromo`). Aylanma import yo'q: promokod moduli faqat
    // repository'lar oladi.
    PromoCodesModule,
    // To'lov holati javobida `acornsAwarded` (§6) — ledgerdan
    // o'qiladi. Aylanma import yo'q: `GamificationModule` Payme'ga
    // bog'lanmaydi.
    GamificationModule,
  ],
  controllers: [
    PaymeController,
    SubscriptionRestoreController,
    PaymeCardsController,
    PaymePayController,
    AutoRenewController,
  ],
  providers: [
    PaymeMerchantService,
    PaymeOrderService,
    PaymeCheckoutService,
    PaymeReconcileService,
    // ── Subscribe API (saqlangan karta) ──
    CardTokenCipher,
    PaymeSubscribeClient,
    PaymeCardsService,
    PaymePayService,
    SubscriptionRenewalService,
    PaymeProcessor,
  ],
})
export class PaymeModule implements OnModuleInit {
  constructor(
    @InjectQueue(PAYME_QUEUE)
    private readonly queue: Queue,
  ) {}

  /**
   * Kunlik yangilash skanerini ro'yxatdan o'tkazadi.
   *
   * `upsertJobScheduler` idempotent: har ishga tushishda bir xil id
   * bilan yoziladi, ya'ni deploy ishni ikkilantirmaydi.
   */
  async onModuleInit(): Promise<void> {
    await this.queue.upsertJobScheduler(
      RENEWAL_SCAN_JOB,
      { pattern: RENEWAL_SCAN_CRON, tz: RENEWAL_SCAN_TZ },
      { name: RENEWAL_SCAN_JOB, opts: { removeOnComplete: true, removeOnFail: 50 } },
    );
  }
}
