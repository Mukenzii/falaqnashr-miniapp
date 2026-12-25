import { Injectable, Logger } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { LocalizedText } from '@common/localization';
import {
  NOTIFICATIONS_QUEUE,
  TEMPLATE_SEND_JOB,
  TemplateSendJobData,
} from '@modules/notifications/notifications.constants';
import { SubscriptionsService } from '@modules/subscriptions/subscriptions.service';
import { SubscriptionStatus } from '@modules/subscriptions/subscription-status.enum';
import { UserSubscription } from '@modules/subscriptions/user-subscription.entity';
import { PaymeOrderType } from '../payme-order-type.enum';
import { PaymePayService } from './payme-pay.service';

/** Bir yurishda ko'rib chiqiladigan obunalar soni (keyingi kuni davom etadi). */
const SCAN_BATCH = 200;

const DAY_MS = 24 * 60 * 60 * 1000;

/** Shablon kodlari (`notificationTemplates` sozlamasida). */
export const RENEW_SOON_TEMPLATE = 'SUBSCRIPTION_RENEW_SOON';
export const RENEWED_TEMPLATE = 'SUBSCRIPTION_RENEWED';
export const RENEW_FAILED_TEMPLATE = 'SUBSCRIPTION_RENEW_FAILED';

/** Bir yurish natijasi — log va test uchun. */
export interface RenewalScanResult {
  reminders: number;
  renewed: number;
  pending: number;
  failed: number;
  /** Yangilash **to'xtatildi**: karta yo'q yoki tarif endi sotilmaydi. */
  stopped: number;
}

/**
 * Obunani saqlangan karta bilan **avtomatik yangilash** (kunlik skaner).
 *
 * Nega Payme modulida: yangilanish to'lov qilish demak, to'lov esa
 * `PaymePayService` da. `SubscriptionsModule` ichiga qo'yish aylanma
 * bog'liqlik yasardi — `PaymeModule` allaqachon `SubscriptionsModule` ni
 * import qiladi (tiklash kontrolleri ham shu sababdan shu yerda).
 *
 * Bildirishnomalar **navbat orqali** yuboriladi (`TEMPLATE_SEND_JOB`):
 * `NotificationsModule` ni import qilmaslik uchun — u ham obunaga
 * bog'lanadi.
 */
@Injectable()
export class SubscriptionRenewalService {
  private readonly logger = new Logger(SubscriptionRenewalService.name);

  constructor(
    private readonly subscriptions: SubscriptionsService,
    private readonly pay: PaymePayService,
    @InjectQueue(NOTIFICATIONS_QUEUE)
    private readonly notifications: Queue,
  ) {}

  /**
   * Kunlik yurish: eslatmalar → yangilash → kartasi yo'qlar.
   *
   * Tartib muhim: eslatma muddat tugashidan **oldin** ketadi, shuning
   * uchun u bilan bir yurishda pul yechilayotgan obunalar kesishmaydi.
   */
  async runDailyScan(now = new Date()): Promise<RenewalScanResult> {
    const result: RenewalScanResult = {
      reminders: 0,
      renewed: 0,
      pending: 0,
      failed: 0,
      stopped: 0,
    };

    const rules = await this.subscriptions.autoRenewRules();
    if (!rules.isEnabled) {
      // Admin rubilnigi: hech kimdan pul yechilmaydi va eslatma ham
      // ketmaydi (aks holda "yangilanadi" deb aytib, yangilamasdik).
      this.logger.log("Avtomatik yangilash sozlamada o'chirilgan — yurish o'tkazib yuborildi");
      return result;
    }

    // Muddat tugaydigan **kun** oxirigacha olinadi, nafaqat "allaqachon
    // tugaganlar": skaner kuniga bir marta ishlaydi, ya'ni soat 03:00 da
    // tugaydigan obuna 10:00 gacha kirishsiz qolardi. Kun ichida
    // yangilanganda `activateByProvider` yangi davrni **eski muddat
    // ustiga** qo'yadi — birorta kun yo'qolmaydi.
    const dueUntil = endOfTashkentDay(now);

    result.reminders = await this.sendReminders(now, rules.reminderDays);
    result.stopped = await this.handleCardless(dueUntil);

    const due = await this.subscriptions.findDueForRenewal(dueUntil, SCAN_BATCH);
    for (const sub of due) {
      // Bittasidagi xato qolganlarini to'xtatmasligi kerak: aks holda
      // bitta buzuq yozuv butun yurishni bloklab qo'yardi.
      const outcome = await this.renewOne(sub, rules.maxAttempts);
      result[outcome] += 1;
    }

    this.logger.log(
      `Avtomatik yangilash: eslatma ${result.reminders}, yangilandi ${result.renewed}, ` +
        `kutilmoqda ${result.pending}, yiqildi ${result.failed}, to'xtatildi ${result.stopped}`,
    );
    return result;
  }

  /**
   * Bitta obunani yangilaydi.
   *
   * `pending` — natija hali ma'lum emas (chek oraliq holatda yoki
   * javob yo'qolgan). Bu **xato emas**: bayroq o'chirilmaydi va ertangi
   * yurish davom ettiradi, `PaymePayService.pay` esa idempotent — o'sha
   * chek bo'yicha ishlaydi, ikkinchi marta pul yechmaydi.
   */
  private async renewOne(
    sub: UserSubscription,
    maxAttempts: number,
  ): Promise<'renewed' | 'pending' | 'failed' | 'stopped'> {
    try {
      // Tarif sotuvda bo'lsa — o'zi; sotuvdan olingan bo'lsa — voris
      // (B3: Gold/Silver → yangi tarif). Ikkalasi ham bo'lmasa endi
      // sotilmaydigan mahsulot uchun pul yechilmaydi.
      const renewalPlan = await this.subscriptions.resolveRenewalPlan(sub.planId);
      if (!renewalPlan) {
        await this.subscriptions.detachAutoRenew(sub.id);
        await this.notify(RENEW_FAILED_TEMPLATE, sub, { days: 0 });
        this.logger.warn(`Obuna ${sub.id}: tarif ${sub.planId} endi sotilmaydi — to'xtatildi`);
        return 'stopped';
      }
      if (renewalPlan.id !== sub.planId) {
        this.logger.log(
          `Obuna ${sub.id}: tarif ${sub.planId} sotuvdan olingan — voris ${renewalPlan.id} da yangilanadi`,
        );
      }

      const renewal = await this.subscriptions.prepareRenewal(sub, renewalPlan.id);

      if (renewal.status !== SubscriptionStatus.PENDING) {
        // Yangilanish allaqachon faollashgan — skanerdan **boshqa**
        // yo'l orqali (chek holatini so'rash ishi yoki "Obunani
        // tiklash"). Bayroq o'sha paytda ko'chgan bo'lishi kerak;
        // qolib ketgan bo'lsa shu yerda tozalanadi va pul
        // **yechilmaydi**.
        await this.subscriptions.detachAutoRenew(sub.id);
        this.logger.warn(
          `Obuna ${sub.id} allaqachon yangilangan (${renewal.id}) — bayroq tozalandi`,
        );
        return 'renewed';
      }

      const result = await this.pay.pay(sub.userId, {
        type: PaymeOrderType.SUBSCRIPTION,
        orderId: renewal.id,
        cardId: sub.renewCardId ?? undefined,
      });

      if (!result.isPaid) {
        return 'pending';
      }

      // Bayroq `activateByProvider` ichida, faollashtirish bilan bir
      // tranzaksiyada ko'chdi — bu yerda qayta yozilmaydi: ikki manba
      // bo'lsa, biri ishlamay qolgan yo'lda bayroq qolib ketardi.
      //
      // Xabar **yangi** qator bo'yicha yuboriladi: `sub.expiresAt` —
      // bugun tugagan sana, matn esa "{date} gacha uzaytirildi" deydi.
      const activated = await this.subscriptions.findSubscriptionById(renewal.id);
      await this.notify(RENEWED_TEMPLATE, activated ?? renewal, { days: 0 });
      return 'renewed';
    } catch (error) {
      const { attempts, disabled } = await this.subscriptions.recordRenewalFailure(
        sub.id,
        maxAttempts,
      );
      this.logger.warn(
        `Obuna yangilanmadi (${sub.id}, urinish ${attempts}/${maxAttempts}` +
          `${disabled ? ", o'chirildi" : ''}): ${error instanceof Error ? error.message : String(error)}`,
      );
      if (disabled) {
        // Xabar **faqat oxirida**: har kungi "to'lov amalga oshmadi"
        // uchta bildirishnoma bo'lib, foydalanuvchini bezdirardi.
        await this.notify(RENEW_FAILED_TEMPLATE, sub, { days: 0 });
      }
      return 'failed';
    }
  }

  /**
   * "Obuna {days} kundan keyin avtomatik yangilanadi" eslatmasi.
   *
   * Takror ketmasligi **yurish chastotasiga** tayanadi: skaner kuniga
   * bir marta ishlaydi va faqat aniq o'sha kuni tugaydiganlarni oladi.
   * Alohida "yuborildi" ustuni shuning uchun kerak emas.
   */
  private async sendReminders(now: Date, reminderDays: number): Promise<number> {
    const target = new Date(now.getTime() + reminderDays * DAY_MS);
    const dayStart = startOfTashkentDay(target);
    const dayEnd = new Date(dayStart.getTime() + DAY_MS);

    const subs = await this.subscriptions.findRenewalReminders(dayStart, dayEnd, SCAN_BATCH);
    let sent = 0;
    for (const sub of subs) {
      if (await this.notify(RENEW_SOON_TEMPLATE, sub, { days: reminderDays })) {
        sent += 1;
      }
    }
    return sent;
  }

  /**
   * Kartasi o'chirilgan obunalar: yangilanmaydi.
   *
   * O'chirilgan kartadan pul yechishga urinmaymiz — bayroq o'chiriladi
   * va foydalanuvchiga xabar beriladi, u yangi karta qo'shib qayta
   * yoqadi. Karta **soft-delete** qilinadi, shuning uchun "karta yo'q"
   * sharti so'rovda join bilan tekshiriladi, nafaqat `renewCardId`
   * `NULL` ligi bilan.
   */
  private async handleCardless(dueUntil: Date): Promise<number> {
    const subs = await this.subscriptions.findAutoRenewWithoutCard(dueUntil, SCAN_BATCH);
    for (const sub of subs) {
      await this.subscriptions.detachAutoRenew(sub.id);
      await this.notify(RENEW_FAILED_TEMPLATE, sub, { days: 0 });
      this.logger.warn(`Obuna ${sub.id}: karta yo'q — avtomatik yangilash o'chirildi`);
    }
    return subs.length;
  }

  /**
   * Shablonni navbatga qo'yadi. Tarif o'chirilgan bo'lsa yuborilmaydi:
   * nomsiz matn ("{plan} obunasi…") chiqib qolmasligi kerak.
   */
  private async notify(
    code: string,
    sub: UserSubscription,
    extra: { days: number },
  ): Promise<boolean> {
    const plan = await this.subscriptions.planForNotice(sub.planId);
    if (!plan) {
      this.logger.warn(`Shablon ${code} yuborilmadi: tarif ${sub.planId} topilmadi`);
      return false;
    }

    const vars: Record<string, string | number | LocalizedText> = {
      // Ko'p tilli: tarif nomi qabul qiluvchining tilida ko'rinadi.
      plan: plan.name,
      amount: plan.price,
      date: formatTashkentDate(sub.expiresAt ?? new Date()),
    };
    if (extra.days > 0) {
      vars.days = extra.days;
    }

    try {
      await this.notifications.add(TEMPLATE_SEND_JOB, {
        code,
        userId: sub.userId,
        vars,
      } satisfies TemplateSendJobData);
      return true;
    } catch (error) {
      // Redis yo'q bo'lsa yangilanishning o'zi to'xtamasligi kerak.
      this.logger.error(
        `Shablon ${code} navbatga qo'yilmadi (${sub.userId}): ${error instanceof Error ? error.message : String(error)}`,
      );
      return false;
    }
  }
}

/** Asia/Tashkent — UTC+5, yozgi vaqt yo'q. */
const TASHKENT_OFFSET_MS = 5 * 60 * 60 * 1000;

/** Berilgan vaqt tushadigan Toshkent kunining **oxiri** (UTC da). */
function endOfTashkentDay(date: Date): Date {
  return new Date(startOfTashkentDay(date).getTime() + DAY_MS - 1);
}

/**
 * Berilgan vaqt tushadigan **Toshkent kunining** boshi (UTC da).
 *
 * Nega kerak: eslatma "uch kundan keyin" degan **kalendar** kun
 * bo'yicha yuboriladi. UTC bo'yicha kesilsa, soat 05:00 dan oldin
 * tugaydigan obunalar bir kun oldin hisoblanardi.
 */
function startOfTashkentDay(date: Date): Date {
  const shifted = new Date(date.getTime() + TASHKENT_OFFSET_MS);
  shifted.setUTCHours(0, 0, 0, 0);
  return new Date(shifted.getTime() - TASHKENT_OFFSET_MS);
}

/** Sana — `DD.MM.YYYY` (Toshkent vaqti bo'yicha). */
function formatTashkentDate(date: Date): string {
  const local = new Date(date.getTime() + TASHKENT_OFFSET_MS);
  const day = String(local.getUTCDate()).padStart(2, '0');
  const month = String(local.getUTCMonth() + 1).padStart(2, '0');
  return `${day}.${month}.${local.getUTCFullYear()}`;
}
