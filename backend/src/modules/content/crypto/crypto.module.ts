import { Module } from '@nestjs/common';
import { CryptoService } from './crypto.service';

/**
 * Envelope encryption xizmati (DEK/KEK). Kontent pipeline va keyingi
 * delivery (3-bosqich) shu `CryptoService` orqali shifrlaydi/ochadi.
 */
@Module({
  providers: [CryptoService],
  exports: [CryptoService],
})
export class CryptoModule {}
