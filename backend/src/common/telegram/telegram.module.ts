import { Global, Module } from '@nestjs/common';
import { TelegramAlertService } from './telegram-alert.service';

/**
 * Telegram ogohlantirishlari — global, chunki har joydan (xato filtri,
 * BullMQ worker'lari) chaqiriladi.
 */
@Global()
@Module({
  providers: [TelegramAlertService],
  exports: [TelegramAlertService],
})
export class TelegramModule {}
