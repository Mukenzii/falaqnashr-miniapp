import { AdminReadersService } from './admin-readers.service';
import { AdminTopService } from './admin-top.service';
import { AdminAnalyticsService } from './admin-analytics.service';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from '@modules/users/entities/user.entity';
import { Book } from '@modules/catalog/books/book.entity';
import { BookEdition } from '@modules/catalog/books/book-edition.entity';
import { Purchase } from '@modules/purchase/purchase.entity';
import { UserSubscription } from '@modules/subscriptions/user-subscription.entity';
import { Review } from '@modules/reviews/review.entity';
import { ReadingProgress } from '@modules/library/reading-progress.entity';
import { Device } from '@modules/devices/device.entity';
import { EncryptedAsset } from '@modules/content/encrypted-asset.entity';
import { AdminService } from './admin.service';
import { AuthModule } from '@modules/auth/auth.module';
import { SubscriptionsModule } from '@modules/subscriptions/subscriptions.module';
import { AdminController } from './admin.controller';
import { AdminAccountsService } from './admin-accounts.service';
import { AdminAccountsController } from './admin-accounts.controller';
import { AdminDemographicsService } from './admin-demographics.service';
import { SettingsModule } from '@modules/settings/settings.module';

/**
 * Admin analitika moduli (TZ: buyurtmalar va analitika) — dashboard
 * ko'rsatkichlari, top kitoblar, foydalanuvchilar va sotuvlar ro'yxati.
 * Sharh moderatsiyasi reviews modulida, push yuborish notifications'da.
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([
      User,
      Book,
      BookEdition,
      Purchase,
      UserSubscription,
      Review,
      ReadingProgress,
      Device,
      EncryptedAsset,
    ]),
    // TokenService — admin bloklanganda/o'chirilganda sessiyalarini bekor qilish.
    AuthModule,
    // To'lovsiz obuna biriktirish (grant) uchun SubscriptionsService.
    SubscriptionsModule,
    // Demografiya hisobotida viloyat va "qayerdan eshitgan" nomlari.
    SettingsModule,
  ],
  controllers: [AdminController, AdminAccountsController],
  providers: [
    AdminService,
    AdminAccountsService,
    AdminDemographicsService,
    AdminAnalyticsService,
    AdminTopService,
    AdminReadersService,
  ],
})
export class AdminModule {}
