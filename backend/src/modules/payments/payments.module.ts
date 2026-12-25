import { SubscriptionGift } from '@modules/gifts/subscription-gift.entity';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Book } from '@modules/catalog/books/book.entity';
import { BookEdition } from '@modules/catalog/books/book-edition.entity';
import { Purchase } from '@modules/purchase/purchase.entity';
import { User } from '@modules/users/entities/user.entity';
import { SubscriptionPlan } from '@modules/subscriptions/subscription-plan.entity';
import { UserSubscription } from '@modules/subscriptions/user-subscription.entity';
import { PaymeTransaction } from '@modules/payment/payme/payme-transaction.entity';
import { PaymentsController } from './payments.controller';
import { PaymentsService } from './payments.service';

/**
 * Xaridlar tarixi (§3.32) — faqat **o'qish**. Boshqa modullarning
 * servislariga emas, entity'lariga tayanadi: tarix bir nechta domenni
 * bitta ro'yxatga yig'adi va hech narsani o'zgartirmaydi, shuning uchun
 * servis bog'liqliklari ortiqcha chalkashlik qo'shgan bo'lardi.
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([
      PaymeTransaction,
      UserSubscription,
      SubscriptionPlan,
      Purchase,
      Book,
      BookEdition,
      User,
      SubscriptionGift,
    ]),
  ],
  controllers: [PaymentsController],
  providers: [PaymentsService],
})
export class PaymentsModule {}
