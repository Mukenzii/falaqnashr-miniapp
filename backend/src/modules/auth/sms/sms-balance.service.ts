import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TelegramAlertService } from '@common/telegram';
import { SMS_BALANCE_PROVIDER, SmsBalanceProvider } from './sms.provider';

/**
 * Provayder hisobidagi qoldiqni kuzatadi va tugashidan **oldin**
 * ogohlantiradi.
 *
 * Sababi: 2026-09-10..14 va 2026-11-16 da Eskiz balansi tugab, OTP SMS'lari
 * jimgina yiqilgan. `requestOtp` navbatga qo'ygandan keyin darhol muvaffaqiyat
 * qaytaradi, shuning uchun foydalanuvchi hech qanday xato ko'rmaydi —
 * shunchaki kod kelmaydi. Nosozlik kunlar davomida sezilmasdan ketgan.
 */
@Injectable()
export class SmsBalanceService {
  private readonly logger = new Logger(SmsBalanceService.name);

  /** Shu qiymat yoki undan past bo'lsa ogohlantiriladi. */
  private readonly minBalance: number;

  constructor(
    @Inject(SMS_BALANCE_PROVIDER)
    private readonly provider: SmsBalanceProvider,
    private readonly telegram: TelegramAlertService,
    config: ConfigService,
  ) {
    this.minBalance = config.get<number>('sms.eskiz.minBalance')!;
  }

  /**
   * Qoldiqni o'qib chegara bilan solishtiradi.
   *
   * Xato ushlanmaydi — chaqiruvchi (BullMQ ishi) uni loglaydi va qayta
   * urinadi. Balansni o'qiy olmaslik o'z-o'zidan ogohlantirilmaydi: agar
   * Eskiz butunlay yotgan bo'lsa, yuborish nosozligi ogohlantirishi
   * (`sms-failed`) allaqachon ketadi.
   */
  async check(): Promise<void> {
    const balance = await this.provider.getBalance();

    if (balance > this.minBalance) {
      this.logger.log(`Eskiz qoldig'i: ${balance} (chegara ${this.minBalance})`);
      return;
    }

    this.logger.warn(`Eskiz qoldig'i kam: ${balance} <= ${this.minBalance}`);
    this.telegram.alert('sms-balance-low', '💸 *SMS balansi tugayapti*', [
      `*Provayder:* Eskiz`,
      `*Qoldiq:* ${balance}`,
      `*Chegara:* ${this.minBalance}`,
      '',
      "_Balans tugasa OTP SMS'lari jimgina yiqiladi — foydalanuvchi xato ko'rmaydi,",
      "kod esa kelmaydi. my.eskiz.uz da hisobni to'ldiring._",
    ]);
  }
}
