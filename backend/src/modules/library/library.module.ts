import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Book } from '@modules/catalog/books/book.entity';
import { Purchase } from '@modules/purchase/purchase.entity';
import { License } from '@modules/licensing/license.entity';
import { EncryptedAsset } from '@modules/content/encrypted-asset.entity';
import { SettingsModule } from '@modules/settings/settings.module';
import { SavedBook } from './saved-book.entity';
import { ReadingProgress } from './reading-progress.entity';
import { Bookmark } from './bookmark.entity';
import { LibraryService } from './library.service';
import { LibraryController } from './library.controller';
import { ProgressRules } from './progress-rules';

/**
 * Kutubxona moduli (TZ: Library tablari) — Saved/wishlist, o'qish progressi
 * (resume + Now reading + davom ettirish vidjeti) va xatcho'plar. Purchased
 * va Downloaded tablari purchase/license jadvallaridan o'qiladi.
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([
      SavedBook,
      ReadingProgress,
      Bookmark,
      Purchase,
      License,
      Book,
      EncryptedAsset,
    ]),
    // "Tugatildi" chegarasi va soat farqi adminkadan boshqariladi.
    SettingsModule,
  ],
  controllers: [LibraryController],
  providers: [LibraryService, ProgressRules],
  exports: [LibraryService],
})
export class LibraryModule {}
