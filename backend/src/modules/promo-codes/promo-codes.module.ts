import { Module } from '@nestjs/common';
import { AuditModule } from '@modules/audit/audit.module';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Book } from '@modules/catalog/books/book.entity';
import { Purchase } from '@modules/purchase/purchase.entity';
import { SubscriptionPlan } from '@modules/subscriptions/subscription-plan.entity';
import { UserSubscription } from '@modules/subscriptions/user-subscription.entity';
import { User } from '@modules/users/entities/user.entity';
import { PromoCode } from './promo-code.entity';
import { PromoRedemption } from './promo-redemption.entity';
import { PromoCodesService } from './promo-codes.service';
import { PromoCodesController } from './promo-codes.controller';
import { AdminPromoCodesController } from './admin-promo-codes.controller';

/**
 * Promokodlar (`commerce-notifications-support.md` §7).
 *
 * Narx va "ilgari to'lov qilganmi" uchun service'lar emas,
 * **repository'lar** inject qilinadi: boshqa modullarning
 * service'ini tortish ularning barcha bog'liqliklarini ham olib
 * kelardi, kerak bo'lgani esa bir nechta `findOne`.
 */
@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([
      PromoCode,
      PromoRedemption,
      SubscriptionPlan,
      UserSubscription,
      Purchase,
      Book,
      User,
    ]),
  ],
  controllers: [AdminPromoCodesController, PromoCodesController],
  providers: [PromoCodesService],
  exports: [PromoCodesService],
})
export class PromoCodesModule {}
