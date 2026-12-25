import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { GAMIFICATION_QUEUE } from '@modules/gamification/gamification.constants';
import { SettingsModule } from '@modules/settings/settings.module';
import { PromoCodesModule } from '@modules/promo-codes/promo-codes.module';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SubscriptionPlan } from './subscription-plan.entity';
import { UserSubscription } from './user-subscription.entity';
import { SubscriptionsService } from './subscriptions.service';
import { SubscriptionsController } from './subscriptions.controller';
import { SubscriptionPlansController } from './subscription-plans.controller';
import { AdminSubscriptionPlansController } from './admin-subscription-plans.controller';

/**
 * Obuna moduli — tariflar (admin CRUD) va foydalanuvchi obunasi. To'lov mock
 * provider orqali. `hasActiveSubscription` AccessService'da ishlatiladi.
 */
@Module({
  imports: [
    // Obuna xaridi uchun yong'oq (§6) navbat orqali beriladi:
    // `GamificationModule` ni to'g'ridan import qilish aylanma
    // bog'liqlik yasardi (`GamificationModule` → `SubscriptionsModule`).
    BullModule.registerQueue({ name: GAMIFICATION_QUEUE }),
    // `subscription` kaliti: tarif kartasiga darajaga xos
    // maydonlar shundan qo'shiladi (§6.3).
    SettingsModule,
    // Promokodni to'lovga ulash (B1). Aylanma bog'liqlik yo'q:
    // `PromoCodesModule` faqat repository'larni oladi, boshqa
    // modullarning service'ini tortmaydi.
    PromoCodesModule,
    TypeOrmModule.forFeature([SubscriptionPlan, UserSubscription]),
  ],
  controllers: [
    SubscriptionPlansController,
    AdminSubscriptionPlansController,
    SubscriptionsController,
  ],
  providers: [SubscriptionsService],
  exports: [SubscriptionsService],
})
export class SubscriptionsModule {}
