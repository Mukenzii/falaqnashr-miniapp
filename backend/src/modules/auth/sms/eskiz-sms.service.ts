import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { RedisService } from '@redis';
import { SmsBalanceProvider, SmsProvider } from './sms.provider';
import { SmsSendError } from './sms-send.error';

/**
 * Eskiz.uz (https://eskiz.uz) SMS API integratsiyasi.
 * Auth token Redis'da keshlanadi va 401'da avtomatik yangilanadi.
 */
@Injectable()
export class EskizSmsService implements SmsProvider, SmsBalanceProvider {
  private readonly logger = new Logger('EskizSms');
  private readonly baseUrl: string;
  private readonly email: string;
  private readonly password: string;
  private readonly from: string;

  /** Eskiz tokeni ~30 kun amal qiladi; ehtiyot uchun 25 kun keshlaymiz. */
  private static readonly TOKEN_TTL = 25 * 24 * 60 * 60;
  private static readonly TOKEN_KEY = 'sms:eskiz:token';

  /** Telegram xabari va log uchun sabab satrining chegarasi. */
  private static readonly REASON_MAX = 200;

  /**
   * Provayder so'rovlarining chegarasi.
   *
   * Majburiy: `fetch` (undici) sukut bo'yicha ~300 soniya kutadi. Eskiz
   * ulanishni "ushlab" turgan holatda OTP kodi `OTP_TTL` (300s) tugagandan
   * keyin yuborilib, foydalanuvchi uchun allaqachon amal qilmaydigan bo'lib
   * qolardi. Navbat slotini uzoq egallash xavfi ham shu bilan chegaralanadi
   * (`SmsProcessor` ning `concurrency` izohiga qarang).
   */
  private static readonly TIMEOUT_MS = 15_000;

  constructor(
    config: ConfigService,
    private readonly redis: RedisService,
  ) {
    this.baseUrl = config.get<string>('sms.eskiz.baseUrl')!;
    this.email = config.get<string>('sms.eskiz.email')!;
    this.password = config.get<string>('sms.eskiz.password')!;
    this.from = config.get<string>('sms.eskiz.from')!;
  }

  async send(phone: string, text: string): Promise<void> {
    const mobilePhone = phone.replace(/\D/g, '');
    const response = await this.authorized((token) => this.postSms(token, mobilePhone, text));

    if (!response.ok) {
      const body = await response.text().catch(() => '');
      this.logger.error(`SMS yuborilmadi (${response.status}): ${body}`);
      // Provayderning sababi xato bilan birga ketadi — ogohlantirish
      // "balansni to'ldiring" deyishi uchun (`SmsSendError` izohiga qarang).
      throw new SmsSendError(EskizSmsService.reasonFrom(body), response.status);
    }
  }

  /**
   * Hisobdagi qoldiq (`/user/get-limit` javobidagi `data.balance`).
   *
   * Xato yutilmaydi: chaqiruvchi (`SmsBalanceService`) nosozlikni loglashi
   * va qayta urinishi kerak — jimgina `0` qaytarilsa yolg'on ogohlantirish
   * ketardi.
   */
  async getBalance(): Promise<number> {
    const response = await this.authorized((token) =>
      fetch(`${this.baseUrl}/user/get-limit`, {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(EskizSmsService.TIMEOUT_MS),
      }),
    );

    if (!response.ok) {
      const body = await response.text().catch(() => '');
      // Tana kesiladi: proksi 5 KB HTML xato sahifasi qaytarsa, to'liq matn
      // Telegram chegarasidan (4096 belgi) oshib ketardi va ogohlantirish
      // jimgina yo'qolardi.
      throw new Error(
        `Eskiz qoldig'i o'qilmadi (${response.status}): ${EskizSmsService.reasonFrom(body)}`,
      );
    }

    const json = (await response.json()) as { data?: { balance?: unknown } };
    return EskizSmsService.parseBalance(json.data?.balance);
  }

  /**
   * Javobdagi qoldiqni raqamga aylantiradi.
   *
   * `Number()` ga to'g'ridan-to'g'ri berib bo'lmaydi: `Number(null)`,
   * `Number('')`, `Number(false)` va `Number([])` — hammasi `0` bo'lib
   * `Number.isFinite` dan o'tadi. Eskiz javob sxemasini o'zgartirib
   * `balance` ni `null` qilsa yoki maydonni ko'chirsa, hisob to'la bo'lsa
   * ham har kuni ikki marta "balans tugayapti" xabari kelardi. Shuning
   * uchun faqat raqam va bo'sh bo'lmagan satr qabul qilinadi.
   */
  private static parseBalance(raw: unknown): number {
    if (typeof raw === 'number' && Number.isFinite(raw)) {
      return raw;
    }
    if (typeof raw === 'string' && raw.trim()) {
      const parsed = Number(raw);
      if (Number.isFinite(parsed)) {
        return parsed;
      }
    }
    throw new Error(
      `Eskiz javobida \`data.balance\` raqam emas: ${String(JSON.stringify(raw)).slice(0, 80)}`,
    );
  }

  /**
   * So'rovni keshlangan token bilan bajaradi; token eskirgan bo'lsa (`401`)
   * bir marta qayta login qilib takrorlaydi.
   */
  private async authorized(call: (token: string) => Promise<Response>): Promise<Response> {
    const response = await call(await this.getToken());
    if (response.status !== 401) {
      return response;
    }
    return call(await this.login());
  }

  /** Provayder javobidan odam o'qiydigan sababni ajratadi. */
  private static reasonFrom(body: string): string {
    let text = body;
    try {
      const json = JSON.parse(body) as { message?: unknown };
      if (typeof json.message === 'string') {
        text = json.message;
      }
    } catch {
      // JSON emas — xom matn ishlatiladi.
    }
    return text.trim().slice(0, EskizSmsService.REASON_MAX) || 'sabab aytilmadi';
  }

  private postSms(token: string, mobilePhone: string, message: string): Promise<Response> {
    const body = new URLSearchParams({
      mobile_phone: mobilePhone,
      message,
      from: this.from,
    });

    return fetch(`${this.baseUrl}/message/sms/send`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body,
      signal: AbortSignal.timeout(EskizSmsService.TIMEOUT_MS),
    });
  }

  private async getToken(): Promise<string> {
    const cached = await this.redis.get(EskizSmsService.TOKEN_KEY);
    return cached ?? this.login();
  }

  private async login(): Promise<string> {
    const body = new URLSearchParams({
      email: this.email,
      password: this.password,
    });

    const response = await fetch(`${this.baseUrl}/auth/login`, {
      method: 'POST',
      body,
      signal: AbortSignal.timeout(EskizSmsService.TIMEOUT_MS),
    });

    if (!response.ok) {
      this.logger.error(`Eskiz login muvaffaqiyatsiz (${response.status})`);
      throw new SmsSendError(`Eskiz login muvaffaqiyatsiz (${response.status})`, response.status);
    }

    const json = (await response.json()) as { data?: { token?: string } };
    const token = json.data?.token;
    if (!token) {
      // Loglanadi, chunki `SmsSendError.message` i18n kaliti bo'lib qoladi:
      // aks holda logda sabab o'rnida `auth.sms_send_failed` turardi.
      this.logger.error("Eskiz login javobida token yo'q");
      throw new SmsSendError("Eskiz login javobida token yo'q");
    }

    await this.redis.set(EskizSmsService.TOKEN_KEY, token, EskizSmsService.TOKEN_TTL);
    return token;
  }
}
