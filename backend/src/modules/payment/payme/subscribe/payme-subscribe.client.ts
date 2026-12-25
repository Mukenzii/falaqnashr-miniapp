import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  PaymeSubscribeMethod,
  RECEIPT_TYPE_SALE,
  SUBSCRIBE_TIMEOUT_MS,
} from './payme-subscribe.constants';

/** Payme qaytaradigan karta ma'lumoti (`result.card`). */
export interface PaymeCardInfo {
  /** Maskalangan raqam — `860006******6311`. Saqlash xavfsiz (hujjat ruxsati). */
  number: string;
  /** Amal qilish muddati — `03/99`. */
  expire: string;
  /** Karta tokeni — **maxfiy**: u bilan kartadan pul yechish mumkin. */
  token: string;
  /** Keyingi to'lovlar uchun ruxsat (avto-yangilash shunga tayanadi). */
  recurrent: boolean;
  /** OTP bilan tasdiqlanganmi. */
  verify: boolean;
}

/** Fiskal chek elementi (`detail.items[]`). Narxlar tiyinda. */
export interface PaymeReceiptItem {
  title: string;
  price: number;
  count: number;
  /** IKPU / MXIK kodi. */
  code: string;
  package_code: string;
  vat_percent: number;
}

/** Payme chek obyekti (`result.receipt`) — bizga kerak bo'lgan maydonlar. */
export interface PaymeReceiptDoc {
  _id: string;
  state: number;
  amount: number;
  create_time: number;
  pay_time: number;
  cancel_time: number;
  /** Payme xato obyekti (bo'lsa) — faqat log va diagnostika uchun. */
  error: unknown;
}

/** To'lovchi haqida ma'lumot — Payme anti-fraud tizimi uchun (ixtiyoriy). */
export interface PaymePayer {
  id?: string;
  phone?: string;
}

/**
 * Payme Subscribe API xatosi (JSON-RPC `error`).
 *
 * Payme xato kodlari rasmiy hujjatda **ro'yxatlanmagan**, shuning uchun kodga
 * qarab shartli mantiq qurilmaydi: kod va xabar faqat logga va diagnostikaga
 * tushadi, foydalanuvchiga esa i18n xabari ko'rsatiladi.
 */
export class PaymeSubscribeError extends Error {
  constructor(
    readonly code: number,
    readonly rawMessage: string,
    readonly method: string,
  ) {
    super(`${method} → ${code}: ${rawMessage}`);
    this.name = 'PaymeSubscribeError';
  }
}

/** Payme `error.message` satr yoki `{ru,uz,en}` bo'lishi mumkin. */
function readErrorMessage(message: unknown): string {
  if (typeof message === 'string') {
    return message;
  }
  if (message && typeof message === 'object') {
    const bag = message as Record<string, unknown>;
    for (const lang of ['uz', 'ru', 'en']) {
      if (typeof bag[lang] === 'string') {
        return bag[lang] as string;
      }
    }
  }
  return 'unknown';
}

/**
 * Payme Subscribe API transporti — yagona tashqi chaqiruv nuqtasi.
 *
 * Bu klass **faqat** protokolni biladi: HTTP, JSON-RPC, timeout va xato
 * aylantirish. Domen qarorlari (kim qanday kartani saqlaydi, qaysi buyurtma
 * to'lanadi) yuqoridagi servislarda qoladi.
 *
 * **Maxfiylik:** karta raqami bu serverga hech qachon tushmaydi — `cards.create`
 * va OTP tasdiqlash ilovadan to'g'ridan Payme'ga ketadi. Bu klass faqat
 * tasdiqlangan **token** bilan ishlaydi va tokenni hech qachon logga yozmaydi.
 */
@Injectable()
export class PaymeSubscribeClient {
  private readonly logger = new Logger(PaymeSubscribeClient.name);
  private readonly apiUrl: string;
  private readonly merchantId: string | null;
  private readonly authHeader: string | null;
  private requestId = 0;

  constructor(config: ConfigService) {
    this.apiUrl = config.get<string>('payme.subscribe.apiUrl') as string;
    const merchantId = config.get<string>('payme.merchantId');
    // Server tomoni metodlari kassa kaliti bilan avtorizatsiya qiladi:
    // `X-Auth: {id}:{key}` (hujjat: "Protokol Subscribe API").
    const key =
      config.get<string>('payme.subscribe.key') || config.get<string>('payme.key') || undefined;
    this.merchantId = merchantId || null;
    this.authHeader = merchantId && key ? `${merchantId}:${key}` : null;

    if (!this.authHeader) {
      this.logger.warn(
        "Payme Subscribe API sozlanmagan (PAYME_MERCHANT_ID / PAYME_SUBSCRIBE_KEY) — karta to'lovlari o'chiq.",
      );
    }
  }

  /** Sozlangan va ishlatishga tayyormi. */
  get enabled(): boolean {
    return this.authHeader !== null;
  }

  /**
   * Ilovaga beriladigan sozlama: kassa id'si va endpoint.
   *
   * `merchantId` maxfiy emas — u allaqachon checkout URL ichida ketadi.
   * Kassa **kaliti** esa bu yerdan hech qachon chiqmaydi: `cards.create`,
   * `cards.get_verify_code` va `cards.verify` uchun `X-Auth` da faqat
   * `merchant_id` kerak (hujjat: "Front-End: X-Auth: {id}").
   */
  get publicConfig(): { merchantId: string; apiUrl: string } | null {
    return this.merchantId ? { merchantId: this.merchantId, apiUrl: this.apiUrl } : null;
  }

  /** Karta tokeni haqida ma'lumot — tasdiqlangan va qayta ishlatiladiganmi. */
  cardsCheck(token: string): Promise<PaymeCardInfo> {
    return this.callCard(PaymeSubscribeMethod.CARDS_CHECK, { token });
  }

  /** Karta tokenini Payme tomonida o'chiradi. */
  async cardsRemove(token: string): Promise<boolean> {
    const result = await this.call<{ success?: boolean }>(PaymeSubscribeMethod.CARDS_REMOVE, {
      token,
    });
    return result.success === true;
  }

  /**
   * Chek yaratadi. `amountTiyin` — tiyinda (Payme boshqa birlikni bilmaydi).
   * `items` berilsa fiskal `detail` qo'shiladi.
   */
  async receiptsCreate(input: {
    amountTiyin: number;
    account: Record<string, string>;
    description?: string;
    items?: PaymeReceiptItem[];
  }): Promise<PaymeReceiptDoc> {
    const params: Record<string, unknown> = {
      amount: input.amountTiyin,
      account: input.account,
    };
    if (input.description) {
      params.description = input.description;
    }
    if (input.items?.length) {
      params.detail = { receipt_type: RECEIPT_TYPE_SALE, items: input.items };
    }
    return this.callReceipt(PaymeSubscribeMethod.RECEIPTS_CREATE, params);
  }

  /** Chekni karta tokeni bilan to'laydi. */
  receiptsPay(receiptId: string, token: string, payer?: PaymePayer): Promise<PaymeReceiptDoc> {
    const params: Record<string, unknown> = { id: receiptId, token };
    if (payer && (payer.id || payer.phone)) {
      params.payer = payer;
    }
    return this.callReceipt(PaymeSubscribeMethod.RECEIPTS_PAY, params);
  }

  /** Chek holati (faqat `state`). */
  async receiptsCheck(receiptId: string): Promise<number> {
    const result = await this.call<{ state?: number }>(PaymeSubscribeMethod.RECEIPTS_CHECK, {
      id: receiptId,
    });
    if (typeof result.state !== 'number') {
      throw new PaymeSubscribeError(0, 'state yo`q', PaymeSubscribeMethod.RECEIPTS_CHECK);
    }
    return result.state;
  }

  /** Chekni bekor qilish navbatiga qo'yadi. */
  receiptsCancel(receiptId: string): Promise<PaymeReceiptDoc> {
    return this.callReceipt(PaymeSubscribeMethod.RECEIPTS_CANCEL, { id: receiptId });
  }

  /** `result.card` qaytaradigan metodlar uchun. */
  private async callCard(method: string, params: Record<string, unknown>): Promise<PaymeCardInfo> {
    const result = await this.call<{ card?: PaymeCardInfo }>(method, params);
    if (!result.card?.token) {
      throw new PaymeSubscribeError(0, 'card yo`q', method);
    }
    return result.card;
  }

  /** `result.receipt` qaytaradigan metodlar uchun. */
  private async callReceipt(
    method: string,
    params: Record<string, unknown>,
  ): Promise<PaymeReceiptDoc> {
    const result = await this.call<{ receipt?: PaymeReceiptDoc }>(method, params);
    if (!result.receipt?._id) {
      throw new PaymeSubscribeError(0, 'receipt yo`q', method);
    }
    return result.receipt;
  }

  /**
   * JSON-RPC chaqiruvi. Payme `error` qaytarsa `PaymeSubscribeError`,
   * tarmoq/timeout/HTTP xatosida esa 503 (`payme.unavailable`).
   */
  private async call<T>(method: string, params: Record<string, unknown>): Promise<T> {
    if (!this.authHeader) {
      throw new ServiceUnavailableException('payme.not_configured');
    }

    const id = ++this.requestId;
    let response: Response;
    try {
      response = await fetch(this.apiUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Auth': this.authHeader,
          'Cache-Control': 'no-cache',
        },
        body: JSON.stringify({ id, method, params }),
        signal: AbortSignal.timeout(SUBSCRIBE_TIMEOUT_MS),
      });
    } catch (err) {
      // Tarmoq yoki timeout. Xabarda token bo'lishi mumkin emas (faqat URL).
      this.logger.error(`Payme ${method} chaqiruvi amalga oshmadi: ${describe(err)}`);
      throw new ServiceUnavailableException('payme.unavailable');
    }

    if (!response.ok) {
      this.logger.error(`Payme ${method} HTTP ${response.status}`);
      throw new ServiceUnavailableException('payme.unavailable');
    }

    let body: { result?: T; error?: { code?: number; message?: unknown } };
    try {
      body = (await response.json()) as typeof body;
    } catch {
      this.logger.error(`Payme ${method} javobi JSON emas`);
      throw new ServiceUnavailableException('payme.unavailable');
    }

    if (body.error) {
      const code = body.error.code ?? 0;
      const message = readErrorMessage(body.error.message);
      // Kod va xabar logga tushadi — token yoki PAN emas.
      this.logger.warn(`Payme ${method} xato: code=${code} message=${message}`);
      throw new PaymeSubscribeError(code, message, method);
    }

    if (body.result === undefined || body.result === null) {
      this.logger.error(`Payme ${method} javobida result yo'q`);
      throw new ServiceUnavailableException('payme.unavailable');
    }
    return body.result;
  }
}

/** Xatoni logga yozish uchun qisqa tavsif (stack'siz). */
function describe(err: unknown): string {
  if (err instanceof Error) {
    return `${err.name}: ${err.message}`;
  }
  return String(err);
}
