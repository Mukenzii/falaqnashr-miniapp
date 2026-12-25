import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SubscriptionsModule } from '@modules/subscriptions/subscriptions.module';
import { NotificationsModule } from '@modules/notifications/notifications.module';
import { SubscriptionPlan } from '@modules/subscriptions/subscription-plan.entity';
import { User } from '@modules/users/entities/user.entity';
import { SubscriptionGift } from './subscription-gift.entity';
import { GiftsService } from './gifts.service';
import { GiftsController } from './gifts.controller';

/**
 * Sovg'a obunasi (B13). `PaymeModule` buni import qiladi (fulfillment);
 * bu modul Payme'ni import qilmaydi — aylanma bog'liqlik yo'q.
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([SubscriptionGift, SubscriptionPlan, User]),
    SubscriptionsModule,
    NotificationsModule,
  ],
  controllers: [GiftsController],
  providers: [GiftsService],
  exports: [GiftsService],
})
export class GiftsModule {}
