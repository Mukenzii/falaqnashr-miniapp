import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AccessModule } from '@modules/access/access.module';
import { Book } from '@modules/catalog/books/book.entity';
import { GamificationModule } from '@modules/gamification/gamification.module';
import { SettingsModule } from '@modules/settings/settings.module';
import { Highlight } from './highlight.entity';
import { HighlightsController } from './highlights.controller';
import { HighlightsService } from './highlights.service';

/**
 * Iqtiboslar (BACKEND_API.md §3.26).
 *
 * Nega alohida modul, `library` ichida emas: iqtibos
 * gamifikatsiyaga bog'liq (yong'oq, `Iqtibosshunos` nishoni), ya'ni
 * `LibraryModule` ga qo'yilsa u ham `GamificationModule` ga bog'lanib
 * qolardi — holbuki gamifikatsiya progressni o'qiydi, ya'ni teskari
 * yo'nalish aylanma bog'liqlik bo'lardi.
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([Highlight, Book]),
    // Iqtibos yong'oq beradi, shuning uchun kitobga kirish
    // tekshiriladi (xatcho'pda bunday talab yo'q).
    AccessModule,
    // `quoteCategories` — turkum kodini tekshirish uchun.
    SettingsModule,
    // Yong'oq ledgeri, nishonlar va `earnRules`.
    GamificationModule,
  ],
  controllers: [HighlightsController],
  providers: [HighlightsService],
})
export class HighlightsModule {}
