import { Module, OnModuleInit } from '@nestjs/common';
import { BullModule, InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Author } from './authors/author.entity';
import { Category } from './categories/category.entity';
import { Collection } from './collections/collection.entity';
import { Book } from './books/book.entity';
import { BookEdition } from './books/book-edition.entity';
import { Banner } from './banners/banner.entity';
import { Series } from './series/series.entity';
import { BookV2Meta } from './books/book-v2-meta.entity';
import { EncryptedAsset } from '@modules/content/encrypted-asset.entity';
import { AuthorsService } from './authors/authors.service';
import { CategoriesService } from './categories/categories.service';
import { CollectionsService } from './collections/collections.service';
import { BooksService } from './books/books.service';
import { BannersService } from './banners/banners.service';
import { SeriesService } from './series/series.service';
import { BookV2MetaService } from './books/book-v2-meta.service';
import { BookV2ProjectionService } from './books/book-v2-projection.service';
import { BookCacheService } from './books/book-cache.service';
import { ChapterMapService } from './books/chapter-map.service';
import { AuthorFollow } from './authors/author-follow.entity';
import { AuthorStatsService } from './authors/author-stats.service';
import { BannerV2Meta } from './banners/banner-v2-meta.entity';
import { BannerV2MetaService } from './banners/banner-v2-meta.service';
import { BannerV2ProjectionService } from './banners/banner-v2-projection.service';
import { SubscriptionPlan } from '@modules/subscriptions/subscription-plan.entity';
import { SubscriptionsModule } from '@modules/subscriptions/subscriptions.module';
import { BookChapterMap } from './books/book-chapter-map.entity';
import { AuthorsController } from './authors/authors.controller';
import { CategoriesController } from './categories/categories.controller';
import { CollectionsController } from './collections/collections.controller';
import { BooksController } from './books/books.controller';
import { BannersController } from './banners/banners.controller';
import { SeriesController } from './series/series.controller';
import { AdminBookV2Controller } from './books/admin-book-v2.controller';
import { AdminBannerV2Controller } from './banners/admin-banner-v2.controller';
import { AdminAuthorStatsController } from './authors/admin-author-stats.controller';
import { MeAuthorsController } from './authors/me-authors.controller';
import {
  BookExclusivityService,
  CATALOG_QUEUE,
  MOVE_TO_SUBSCRIPTION_JOB,
  MOVE_TO_SUBSCRIPTION_PATTERN,
} from './books/book-exclusivity.service';
import { BookExclusivityProcessor } from './books/book-exclusivity.processor';

/**
 * Katalog moduli — muallif, kategoriya, kolleksiya, kitob (Book) va bosh
 * sahifa bannerlari. Ommaviy o'qish/qidiruv/filtr + admin CRUD.
 */
@Module({
  imports: [
    BullModule.registerQueue({ name: CATALOG_QUEUE }),
    TypeOrmModule.forFeature([
      Author,
      Category,
      Collection,
      Book,
      BookEdition,
      Banner,
      Series,
      BookV2Meta,
      EncryptedAsset,
      BookChapterMap,
      BannerV2Meta,
      SubscriptionPlan,
      AuthorFollow,
    ]),
    SubscriptionsModule,
  ],
  controllers: [
    AuthorsController,
    CategoriesController,
    CollectionsController,
    BooksController,
    BannersController,
    SeriesController,
    AdminBookV2Controller,
    AdminBannerV2Controller,
    AdminAuthorStatsController,
    MeAuthorsController,
  ],
  providers: [
    AuthorsService,
    CategoriesService,
    CollectionsService,
    BooksService,
    BannersService,
    SeriesService,
    BookV2MetaService,
    BookV2ProjectionService,
    BookCacheService,
    ChapterMapService,
    BannerV2MetaService,
    BannerV2ProjectionService,
    AuthorStatsService,
    BookExclusivityService,
    BookExclusivityProcessor,
  ],
  exports: [
    AuthorsService,
    CategoriesService,
    CollectionsService,
    BooksService,
    BannersService,
    SeriesService,
    BookV2MetaService,
    BookV2ProjectionService,
    BookCacheService,
    ChapterMapService,
    BannerV2MetaService,
    BannerV2ProjectionService,
    AuthorStatsService,
  ],
})
export class CatalogModule implements OnModuleInit {
  constructor(@InjectQueue(CATALOG_QUEUE) private readonly queue: Queue) {}

  /** Soatlik o'tkazishni ro'yxatga oladi (`upsertJobScheduler` idempotent). */
  async onModuleInit(): Promise<void> {
    await this.queue.upsertJobScheduler(
      MOVE_TO_SUBSCRIPTION_JOB,
      { pattern: MOVE_TO_SUBSCRIPTION_PATTERN },
      {
        name: MOVE_TO_SUBSCRIPTION_JOB,
        opts: { attempts: 3, removeOnComplete: true, removeOnFail: 20 },
      },
    );
  }
}
