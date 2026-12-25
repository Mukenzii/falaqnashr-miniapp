import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { UZ_PHONE_REGEX } from '@modules/auth/dto/request-otp.dto';
import { UsersService } from '@modules/users/users.service';
import { BOT_MESSAGES, botLanguage, BotMessages } from './telegram-bot.messages';
import {
  TelegramContact,
  TelegramMessage,
  TelegramUpdate,
  TelegramUser,
} from './telegram-bot.types';

/**
 * The Mini App bot's chat: asks a new user for their phone number, registers
 * the account with that number and their Telegram name (or links the number's
 * existing account), then sends a button that opens the Mini App. The Mini
 * App then signs that account in by itself (`POST /auth/telegram`).
 *
 * The number is trusted because Telegram only lets a user share their own
 * contact with the button, and a forwarded or address-book contact is refused
 * here (`contact.user_id` must be the sender).
 */
@Injectable()
export class TelegramBotService {
  private readonly logger = new Logger(TelegramBotService.name);
  private readonly token?: string;
  private readonly miniAppUrl?: string;

  constructor(
    config: ConfigService,
    private readonly usersService: UsersService,
  ) {
    this.token = config.get<string>('oauth.telegram.botToken');
    this.miniAppUrl = config.get<string>('oauth.telegram.miniAppUrl');
  }

  /** Handles one update. Never throws: Telegram re-sends an update that fails. */
  async handleUpdate(update: TelegramUpdate): Promise<void> {
    const message = update?.message;
    // Only a private chat with a person: no groups, channels or other bots.
    if (!message?.from || message.from.is_bot || message.chat?.type !== 'private') return;
    try {
      if (message.contact) {
        await this.onContact(message, message.from, message.contact);
      } else {
        await this.askPhone(message.chat.id, message.from);
      }
    } catch (error) {
      this.logger.error(
        `Update ${update.update_id} failed: ${error instanceof Error ? error.message : error}`,
      );
    }
  }

  private async onContact(
    message: TelegramMessage,
    from: TelegramUser,
    contact: TelegramContact,
  ): Promise<void> {
    const phone = normalizePhone(contact.phone_number);
    // Someone else's contact, or a number the app does not serve: ask again.
    if (contact.user_id !== from.id || !UZ_PHONE_REGEX.test(phone)) {
      await this.askPhone(message.chat.id, from);
      return;
    }

    const fullName = [from.first_name, from.last_name].filter(Boolean).join(' ').trim();
    await this.usersService.registerFromTelegramContact(phone, String(from.id), fullName);

    const texts = this.texts(from);
    // Two messages: the first removes the phone keyboard, the second carries
    // the button (one message cannot do both).
    await this.send(message.chat.id, texts.linked, { remove_keyboard: true });
    await this.send(
      message.chat.id,
      texts.welcome,
      this.miniAppUrl
        ? { inline_keyboard: [[{ text: texts.open, web_app: { url: this.miniAppUrl } }]] }
        : undefined,
    );
  }

  private askPhone(chatId: number, from: TelegramUser): Promise<void> {
    const texts = this.texts(from);
    return this.send(chatId, `${texts.welcome}\n\n${texts.askPhone}`, {
      keyboard: [[{ text: texts.phone, request_contact: true }]],
      resize_keyboard: true,
      one_time_keyboard: true,
    });
  }

  private texts(from: TelegramUser): BotMessages {
    return BOT_MESSAGES[botLanguage(from.language_code)];
  }

  private async send(chatId: number, text: string, replyMarkup?: object): Promise<void> {
    if (!this.token) return;
    const response = await fetch(`https://api.telegram.org/bot${this.token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
      }),
    });
    if (!response.ok) {
      throw new Error(`sendMessage answered ${response.status}`);
    }
  }
}

/** Telegram sends the number with or without "+", sometimes with spaces. */
export function normalizePhone(raw: string): string {
  const digits = (raw ?? '').replace(/\D/g, '');
  return digits ? `+${digits}` : '';
}
