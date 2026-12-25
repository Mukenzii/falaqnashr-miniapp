import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { Inject, Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { TelegramAlertService } from '@common/telegram';
import { SMS_PROVIDER, SmsProvider } from './sms.provider';
import { SmsBalanceService } from './sms-balance.service';
import { errorReason } from './sms-send.error';
import {
  SEND_SMS_JOB,
  SMS_BALANCE_JOB,
  SMS_QUEUE,
  SendSmsJobData,
  SmsJobData,
} from './sms.constants';

/**
 * `concurrency` ataylab 1 dan katta: timeout bitta **so'rovni** chegaralaydi,
 * bitta **ishni** emas. Bitta OTP ishi eng yomon holatda `login` + `send`,
 * `401` da esa yana ikkisi = ~60 soniya worker'ni egallaydi. Bitta slot
 * bo'lsa Eskiz sekinlashgan paytda navbatdagi o'ninchi foydalanuvchining
 * **birinchi** urinishi ~9 daqiqadan keyin boshlanardi — `OTP_TTL` (300s)
 * allaqachon tugagan bo'lardi. Yuklama kichik (kuniga bir necha yuz SMS),
 * shuning uchun 5 ta parallel so'rov provayder uchun ham xavf emas.
 */
@Processor(SMS_QUEUE, { concurrency: 5 })
export class SmsProcessor extends WorkerHost {
  private readonly logger = new Logger(SmsProcessor.name);

  /** Ogohlantirishdagi sabab satrining chegarasi. */
  private static readonly REASON_MAX = 200;

  constructor(
    @Inject(SMS_PROVIDER)
    private readonly smsProvider: SmsProvider,
    private readonly telegram: TelegramAlertService,
    private readonly balance: SmsBalanceService,
  ) {
    super();
  }

  async process(job: Job<SmsJobData>): Promise<void> {
    switch (job.name) {
      case SEND_SMS_JOB:
        return this.sendSms(job.data as SendSmsJobData);
      case SMS_BALANCE_JOB:
        return this.checkBalance();
      default:
        this.logger.warn(`Noma'lum ish nomi: ${job.name}`);
    }
  }

  private async sendSms({ phone, message }: SendSmsJobData): Promise<void> {
    try {
      await this.smsProvider.send(phone, message);
      this.logger.debug(`Background SMS sent to ${phone}`);
    } catch (error) {
      this.logger.error(`Failed to send background SMS to ${phone}`, (error as Error).stack);
      throw error;
    }
  }

  private async checkBalance(): Promise<void> {
    try {
      await this.balance.check();
    } catch (error) {
      // `errorReason` — `SmsSendError.message` i18n kaliti bo'lib qoladi,
      // ya'ni `error.message` loglansa sabab o'rnida kalit turardi.
      this.logger.error(`Eskiz qoldig'i tekshirilmadi: ${errorReason(error)}`);
      throw error;
    }
  }

  /**
   * Ish **butunlay** yiqilganda (barcha qayta urinishlar tugagach) Telegramga
   * xabar beradi — nosozlikni darhol bilamiz. Oraliq urinishlar uchun xabar
   * yuborilmaydi; `TelegramAlertService` throttling ham qiladi, shuning uchun
   * uzoq nosozlikda guruh xabarga to'lib ketmaydi.
   */
  @OnWorkerEvent('failed')
  onFailed(job: Job<SmsJobData> | undefined, error: Error): void {
    const attempts = job?.opts?.attempts ?? 1;
    if (!job || job.attemptsMade < attempts) {
      return;
    }
    const reason = SmsProcessor.codeSafe(errorReason(error));

    if (job.name === SMS_BALANCE_JOB) {
      // Nazoratchining o'zi yiqilgani ham xabar qilinadi: aks holda Eskiz
      // `/user/get-limit` ni yopib qo'ysa (yuborish esa ishlayversa) qoldiq
      // qo'riqchisi jimgina o'lib qolardi — ya'ni aynan shu o'zgarish
      // tuzatayotgan nosozlik turi qaytarilardi.
      this.telegram.alert('sms-balance-check-failed', "⚠️ *SMS qoldig'i tekshirilmadi*", [
        `*Provayder:* Eskiz`,
        `*Urinish:* ${job.attemptsMade}/${attempts} — hammasi muvaffaqiyatsiz`,
        `*Sabab:* \`${reason}\``,
        '',
        '_Qoldiq nazorati ishlamayapti: balans tugasa oldindan ogohlantirish kelmaydi._',
      ]);
      return;
    }

    if (job.name !== SEND_SMS_JOB) {
      return;
    }

    this.telegram.alert('sms-failed', '📵 *SMS yuborilmadi*', [
      `*Provayder:* Eskiz`,
      `*Raqam:* ${job.data.phone}`,
      `*Urinish:* ${job.attemptsMade}/${attempts} — hammasi muvaffaqiyatsiz`,
      `*Sabab:* \`${reason}\``,
      '',
      '_Batafsil sabab `EskizSms` logida (pm2 logs falaq-api --err)._',
    ]);
  }

  /**
   * Sabab Telegramga **kod-span** ichida ketadi: u yerda `_` va `*` oddiy
   * matn bo'lib ko'rinadi, ya'ni provayderning matni (`auth.sms_send_failed`,
   * `perfectum: Not allowed`) o'zgarmasdan o'qiladi.
   *
   * Teskari apostrof va bo'shliq belgilari (satr ko'chirish, tabulyatsiya)
   * bitta oddiy bo'shliqqa aylantiriladi: ular span'ni vaqtidan oldin yopib
   * `parse_mode: Markdown` ni yiqitardi (Telegram `400` qaytaradi,
   * `TelegramAlertService` esa faqat tarmoq xatosini loglaydi —
   * ogohlantirish jimgina yo'qolardi). Masalan Eskiz oldidagi proksi HTML
   * xato sahifasini qaytarsa aynan shunday bo'lardi.
   *
   * To'rt va undan ko'p raqamli ketma-ketlik **maskalanadi**. Sababi: biz
   * Eskizga yuborgan matnda OTP kodi bor va provayderning validatsiya
   * xatosi (yoki oldidagi proksi) o'sha matnni qaytarib yuborsa, kod
   * telefon raqami bilan **bitta** xabarda Telegram guruhiga tushardi —
   * ya'ni hisobga kirish uchun yetarli juftlik. Eskiz javoblari shunday
   * qilishini kuzatmaganmiz, lekin xavf narxi yuqori, maskalash narxi esa
   * nol: hech bir kerakli sabab ("Please, fill the balance", HTTP holati)
   * uzun raqamga bog'liq emas. Logda to'liq matn qoladi — nosozlikni
   * o'sha yerda tekshiramiz.
   *
   * Uzunlik ham cheklanadi: Telegram xabari 4096 belgidan oshsa butunlay
   * yuborilmaydi (masalan HTML xato sahifasi balans yo'lida kesilmagan
   * holda kelardi).
   */
  private static codeSafe(text: string): string {
    const safe = text
      .replace(/[`\s]+/g, ' ')
      .replace(/\d{4,}/g, '****')
      .trim()
      .slice(0, SmsProcessor.REASON_MAX);
    return safe || 'sabab aytilmadi';
  }
}
