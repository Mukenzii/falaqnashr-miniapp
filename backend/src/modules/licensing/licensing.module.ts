import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Book } from '@modules/catalog/books/book.entity';
import { BookEdition } from '@modules/catalog/books/book-edition.entity';
import { Device } from '@modules/devices/device.entity';
import { EncryptedAsset } from '@modules/content/encrypted-asset.entity';
import { CryptoModule } from '@modules/content/crypto/crypto.module';
import { AccessModule } from '@modules/access/access.module';
import { License } from './license.entity';
import { LicensingService } from './licensing.service';
import { LicensingController } from './licensing.controller';

/**
 * Litsenziya / to'liq kontent delivery moduli. Kirish (AccessModule) +
 * envelope kalit (CryptoModule) + R2 signed URL (StorageService) ni birlashtiradi.
 * Kontent server orqali oqmaydi — faqat o'ralgan kalit va URL beriladi.
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([License, Book, BookEdition, EncryptedAsset, Device]),
    CryptoModule,
    AccessModule,
  ],
  controllers: [LicensingController],
  providers: [LicensingService],
  exports: [LicensingService],
})
export class LicensingModule {}
