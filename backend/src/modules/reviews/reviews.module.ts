import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '@modules/audit/audit.module';
import { Book } from '@modules/catalog/books/book.entity';
import { GamificationModule } from '@modules/gamification/gamification.module';
import { LibraryModule } from '@modules/library/library.module';
import { NotificationsModule } from '@modules/notifications/notifications.module';
import { SettingsModule } from '@modules/settings/settings.module';
import { Review } from './review.entity';
import { ReviewSettingsService } from './review-settings.service';
import { ReviewsService } from './reviews.service';
import { ReviewsController } from './reviews.controller';

/**
 * Sharh va reyting moduli. Har foydalanuvchi har kitobga bitta sharh (upsert);
 * kitobning avgRating/reviewCount denormallari darhol qayta hisoblanadi.
 * Admin moderatsiya (ko'rish/o'chirish) va sharhga admin javobi (egasiga
 * bildirishnoma bilan) shu yerda.
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([Review, Book]),
    LibraryModule,
    NotificationsModule,
    // Moderatsiya tasdiqlaganda +15 yong'oq va `REVIEW_APPROVED`
    // bayrami beriladi.
    GamificationModule,
    AuditModule,
    // `reviewModeration` sozlamasini o'qiydi. `SettingsModule`
    // global emas, shuning uchun aniq import qilinadi.
    SettingsModule,
  ],
  controllers: [ReviewsController],
  providers: [ReviewsService, ReviewSettingsService],
  exports: [ReviewsService],
})
export class ReviewsModule {}
