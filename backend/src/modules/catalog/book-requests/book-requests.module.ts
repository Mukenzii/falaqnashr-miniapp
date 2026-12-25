import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '@modules/audit/audit.module';
import { NotificationsModule } from '@modules/notifications/notifications.module';
import { Book } from '@modules/catalog/books/book.entity';
import { BookRequest } from './book-request.entity';
import { BookRequestAlias } from './book-request-alias.entity';
import { BookRequestGroup } from './book-request-group.entity';
import { BookRequestsService } from './book-requests.service';
import { BookRequestsController } from './book-requests.controller';
import { AdminBookRequestsController } from './admin-book-requests.controller';
import { BookRequestsProcessor } from './book-requests.processor';
import { BOOK_REQUESTS_QUEUE } from './book-requests.constants';

/**
 * Kitob so'rovlari (`moderation.md` §5).
 *
 * Alohida modul: `CatalogModule` allaqachon katta va bu oqim
 * unga bog'liq emas — faqat kitobni tekshirish uchun `Book`
 * repositoryi kerak.
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([BookRequestGroup, BookRequest, BookRequestAlias, Book]),
    BullModule.registerQueue({ name: BOOK_REQUESTS_QUEUE }),
    AuditModule,
    // Kitob chiqqanda so'raganlarga shablon bo'yicha xabar.
    NotificationsModule,
  ],
  controllers: [BookRequestsController, AdminBookRequestsController],
  providers: [BookRequestsService, BookRequestsProcessor],
})
export class BookRequestsModule {}
