import {
  Body,
  Controller,
  Headers,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Post,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiExcludeEndpoint, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { timingSafeEqual } from 'crypto';
import { Public } from '@common/decorators';
import { TelegramBotService } from './telegram-bot.service';
import { TelegramUpdate } from './telegram-bot.types';

/**
 * Receives the Mini App bot's updates from Telegram (webhook). Telegram
 * proves itself with the secret given to `setWebhook`, sent back in the
 * `X-Telegram-Bot-Api-Secret-Token` header. Without a configured secret the
 * endpoint does not exist.
 */
@ApiTags('telegram')
@Controller('telegram/bot')
export class TelegramBotController {
  private readonly secret?: string;

  constructor(
    config: ConfigService,
    private readonly bot: TelegramBotService,
  ) {
    this.secret = config.get<string>('oauth.telegram.webhookSecret');
  }

  @ApiExcludeEndpoint()
  @Public()
  @SkipThrottle()
  @Post('webhook')
  @HttpCode(HttpStatus.OK)
  async webhook(
    @Headers('x-telegram-bot-api-secret-token') token: string | undefined,
    @Body() update: TelegramUpdate,
  ): Promise<{ ok: true }> {
    if (!this.secret || !sameSecret(token, this.secret)) {
      throw new NotFoundException();
    }
    await this.bot.handleUpdate(update);
    return { ok: true };
  }
}

function sameSecret(given: string | undefined, expected: string): boolean {
  if (typeof given !== 'string') return false;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}
