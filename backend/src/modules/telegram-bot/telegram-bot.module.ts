import { Module } from '@nestjs/common';
import { UsersModule } from '@modules/users/users.module';
import { TelegramBotController } from './telegram-bot.controller';
import { TelegramBotService } from './telegram-bot.service';

/** The Mini App bot's chat: phone registration and the "open" button. */
@Module({
  imports: [UsersModule],
  controllers: [TelegramBotController],
  providers: [TelegramBotService],
})
export class TelegramBotModule {}
