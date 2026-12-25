import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BookEdition } from '@modules/catalog/books/book-edition.entity';
import { SettingsModule } from '@modules/settings/settings.module';
import { CryptoModule } from './crypto/crypto.module';
import { Book } from '@modules/catalog/books/book.entity';
import { EncryptedAsset } from './encrypted-asset.entity';
import { CatalogModule } from '@modules/catalog/catalog.module';
import { ContentService } from './content.service';
import { ContentController } from './content.controller';
import { ContentProcessor } from './content.processor';
import { DocxConvertService } from './docx/docx-convert.service';
import { CONTENT_QUEUE } from './content.constants';

/**
 * Kontent pipeline: presigned yuklash → BullMQ worker (Word bo'lsa avval EPUB'ga
 * konvertatsiya) → shifrlash (AES-256) → R2'ga ciphertext → bepul preview
 * delivery. R2'da hech qachon ochiq fayl yo'q.
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([EncryptedAsset, BookEdition, Book]),
    CatalogModule,
    CryptoModule,
    SettingsModule,
    BullModule.registerQueue({ name: CONTENT_QUEUE }),
  ],
  controllers: [ContentController],
  providers: [ContentService, ContentProcessor, DocxConvertService],
})
export class ContentModule {}
