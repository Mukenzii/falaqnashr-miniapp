import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

/**
 * Telegram guruhga ogohlantirish yuboradi (server nosozliklari uchun).
 *
 * Bir xil muammo uzoq davom etsa (masalan SMS provayderi 2 soat yotsa) yuzlab
 * xabar kelmasligi uchun **kalit bo'yicha throttling** bor: bitta `key` uchun
 * `THROTTLE_MS` ichida faqat bitta xabar ketadi.
 */
@Injectable()
export class TelegramAlertService {
  private readonly logger = new Logger(TelegramAlertService.name);

  /** Bir xil kalitli ogohlantirish shu muddat ichida takrorlanmaydi. */
  private static readonly THROTTLE_MS = 15 * 60 * 1000;

  /**
   * Kalit → oxirgi yuborilgan vaqt. Xotirada saqlanadi — ilova bitta
   * instansda ishlaydi (PM2 `instances: 1`). Cluster'ga o'tilsa Redis'ga
   * ko'chirish kerak.
   */
  private readonly lastSentAt = new Map<string, number>();

  private readonly token?: string;
  private readonly chatId?: string;
  /** Forum guruhdagi mavzu — berilmasa xabar "General"ga tushadi. */
  private readonly topicId?: number;
  private readonly enabled: boolean;

  constructor(config: ConfigService) {
    this.token = config.get<string>('telegram.botToken');
    this.chatId = config.get<string>('telegram.chatId');
    const topicId = Number(config.get<string>('telegram.topicId'));
    this.topicId = Number.isInteger(topicId) && topicId > 0 ? topicId : undefined;
    // Dev/test'da guruhni ifloslantirmaymiz.
    this.enabled = config.get<string>('app.env') === 'production' && !!this.token && !!this.chatId;
  }

  /**
   * Ogohlantirish yuboradi (fire-and-forget — chaqiruvchi kutmaydi va
   * Telegram xatosi asosiy oqimga ta'sir qilmaydi).
   *
   * @param key   Bir xil muammoni guruhlash kaliti (masalan `sms-failed`).
   * @param title Sarlavha (emoji bilan).
   * @param lines Xabar qatorlari.
   */
  alert(key: string, title: string, lines: string[]): void {
    if (!this.enabled || this.isThrottled(key)) {
      return;
    }
    this.lastSentAt.set(key, Date.now());

    const text = [`${title}`, ...lines].join('\n');
    fetch(`https://api.telegram.org/bot${this.token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: this.chatId,
        ...(this.topicId ? { message_thread_id: this.topicId } : {}),
        text,
        parse_mode: 'Markdown',
      }),
    }).catch((err) => {
      this.logger.error(`Telegramga yuborilmadi: ${err instanceof Error ? err.message : err}`);
    });
  }

  private isThrottled(key: string): boolean {
    const last = this.lastSentAt.get(key);
    return last !== undefined && Date.now() - last < TelegramAlertService.THROTTLE_MS;
  }
}
