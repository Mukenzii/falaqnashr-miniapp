import { Global, Module } from '@nestjs/common';
import { StorageService } from './storage.service';

/**
 * Global fayl saqlash moduli (Cloudflare R2). Avatar, kitob muqovasi,
 * audio/pdf — barchasi shu `StorageService` orqali yuklanadi.
 */
@Global()
@Module({
  providers: [StorageService],
  exports: [StorageService],
})
export class StorageModule {}
