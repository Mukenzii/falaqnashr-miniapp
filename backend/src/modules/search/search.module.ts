import { forwardRef, Global, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SettingsModule } from '@modules/settings/settings.module';
import { Category } from '@modules/catalog/categories/category.entity';
import { Series } from '@modules/catalog/series/series.entity';
import { BookV2Meta } from '@modules/catalog/books/book-v2-meta.entity';
import { CatalogModule } from '@modules/catalog/catalog.module';
import { SearchSettingsService } from './search-settings.service';
import { SearchService } from './search.service';
import { SearchController } from './search.controller';
import { AdminSearchController } from './admin-search.controller';
import { SearchLogService } from './search-log.service';
import { SearchQueryLog } from './search-query-log.entity';

/**
 * Qidiruv qoidalari (normalizatsiya, sinonimlar) — global, chunki
 * ularni kitob, muallif va kelgusi `GET /search` moduli birga
 * ishlatadi va hammasi bitta sozlamaga tayanadi.
 */
@Global()
@Module({
  imports: [
    SettingsModule,
    TypeOrmModule.forFeature([Category, Series, BookV2Meta, SearchQueryLog]),
    // Katalog ham `SearchSettingsService` ni ishlatadi (global modul),
    // qidiruv esa katalog servislarini — sikl `forwardRef` bilan
    // uziladi.
    forwardRef(() => CatalogModule),
  ],
  controllers: [SearchController, AdminSearchController],
  providers: [SearchSettingsService, SearchService, SearchLogService],
  exports: [SearchSettingsService],
})
export class SearchModule {}
