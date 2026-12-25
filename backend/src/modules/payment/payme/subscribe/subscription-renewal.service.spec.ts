import { HttpException, HttpStatus, Logger } from '@nestjs/common';
import { Queue } from 'bullmq';
import { SubscriptionStatus } from '@modules/subscriptions/subscription-status.enum';
import { SubscriptionsService } from '@modules/subscriptions/subscriptions.service';
import { UserSubscription } from '@modules/subscriptions/user-subscription.entity';
import { TEMPLATE_SEND_JOB } from '@modules/notifications/notifications.constants';
import { PaymeOrderType } from '../payme-order-type.enum';
import { PaymePayService } from './payme-pay.service';
import {
  RENEWED_TEMPLATE,
  RENEW_FAILED_TEMPLATE,
  RENEW_SOON_TEMPLATE,
  SubscriptionRenewalService,
} from './subscription-renewal.service';

const RULES = { isEnabled: true, reminderDays: 3, maxAttempts: 3 };

const PLAN = { name: { uz: 'Gold 1 oy' }, price: 49_000 };

function sub(over: Partial<UserSubscription> = {}): UserSubscription {
  return {
    id: 'obuna-1',
    userId: 'foydalanuvchi-1',
    planId: 'tarif-1',
    autoRenew: true,
    renewCardId: 'karta-1',
    renewAttempts: 0,
    expiresAt: new Date('2026-11-05T10:00:00Z'),
    ...over,
  } as UserSubscription;
}

function build(over: { rules?: typeof RULES } = {}) {
  const subscriptions = {
    autoRenewRules: jest.fn().mockResolvedValue(over.rules ?? RULES),
    // Tarif sotuvda — yangilash o'sha tarifda.
    resolveRenewalPlan: jest.fn().mockResolvedValue({ id: 'tarif-1', ...PLAN }),
    findSubscriptionById: jest.fn().mockResolvedValue(null),
    planForNotice: jest.fn().mockResolvedValue(PLAN),
    findRenewalReminders: jest.fn().mockResolvedValue([]),
    findAutoRenewWithoutCard: jest.fn().mockResolvedValue([]),
    findDueForRenewal: jest.fn().mockResolvedValue([]),
    prepareRenewal: jest.fn(async (s: UserSubscription) => ({
      ...s,
      id: 'yangi-1',
      status: SubscriptionStatus.PENDING,
    })),
    recordRenewalFailure: jest.fn().mockResolvedValue({ attempts: 1, disabled: false }),
    detachAutoRenew: jest.fn(),
  } as unknown as jest.Mocked<SubscriptionsService>;

  const pay = {
    pay: jest
      .fn()
      .mockResolvedValue({ receiptId: 'chek-1', state: 4, isPaid: true, isPending: false }),
  } as unknown as jest.Mocked<PaymePayService>;

  const queue = { add: jest.fn() } as unknown as jest.Mocked<Queue>;

  const service = new SubscriptionRenewalService(subscriptions, pay, queue);
  return { service, subscriptions: subscriptions as any, pay: pay as any, queue };
}

/** Navbatga qo'yilgan shablon kodlari. */
function sentCodes(queue: jest.Mocked<Queue>): string[] {
  return (queue.add as jest.Mock).mock.calls.map((call) => call[1].code);
}

describe('SubscriptionRenewalService', () => {
  let logWarn: jest.SpyInstance;
  let logError: jest.SpyInstance;
  let logLog: jest.SpyInstance;

  beforeEach(() => {
    logWarn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    logError = jest.spyOn(Logger.prototype, 'error').mockImplementation();
    logLog = jest.spyOn(Logger.prototype, 'log').mockImplementation();
  });

  afterEach(() => {
    logWarn.mockRestore();
    logError.mockRestore();
    logLog.mockRestore();
  });

  describe('rubilnik', () => {
    it("sozlamada o'chirilgan bo'lsa hech kimdan pul yechilmaydi", async () => {
      const { service, pay, subscriptions, queue } = build({
        rules: { ...RULES, isEnabled: false },
      });

      const result = await service.runDailyScan();

      expect(result).toEqual({ reminders: 0, renewed: 0, pending: 0, failed: 0, stopped: 0 });
      expect(pay.pay).not.toHaveBeenCalled();
      expect(subscriptions.findDueForRenewal).not.toHaveBeenCalled();
      // Eslatma ham ketmaydi: "yangilanadi" deb aytib, yangilamaslik yomon.
      expect(queue.add).not.toHaveBeenCalled();
    });
  });

  describe('yangilash', () => {
    it("to'langanda xabar ketadi; bayroqni skaner yozmaydi", async () => {
      // Bayroq `activateByProvider` ichida, faollashtirish bilan bir
      // tranzaksiyada ko'chadi. Skaner ham yozsa, ikki manba paydo
      // bo'lardi va faollashtirish boshqa yo'ldan bo'lgan holatda
      // bayroq qolib ketardi (aynan shu xato topilgan edi).
      const { service, subscriptions, pay, queue } = build();
      subscriptions.findDueForRenewal.mockResolvedValue([sub()]);

      const result = await service.runDailyScan();

      expect(pay.pay).toHaveBeenCalledWith('foydalanuvchi-1', {
        type: PaymeOrderType.SUBSCRIPTION,
        orderId: 'yangi-1',
        cardId: 'karta-1',
      });
      expect(subscriptions.detachAutoRenew).not.toHaveBeenCalled();
      expect(sentCodes(queue)).toEqual([RENEWED_TEMPLATE]);
      expect(result.renewed).toBe(1);
    });

    it("yangilanish allaqachon faollashgan bo'lsa PUL YECHILMAYDI", async () => {
      // Chek holatini so'rash ishi yoki "Obunani tiklash" yangilanishni
      // faollashtirgan bo'lishi mumkin. Ilgari skaner `PENDING` qator
      // topmay, **yangisini** yasab ikkinchi marta pul yechardi.
      const { service, subscriptions, pay, queue } = build();
      subscriptions.findDueForRenewal.mockResolvedValue([sub()]);
      subscriptions.prepareRenewal.mockResolvedValue({
        id: 'yangi-1',
        status: SubscriptionStatus.ACTIVE,
      } as UserSubscription);

      const result = await service.runDailyScan();

      expect(pay.pay).not.toHaveBeenCalled();
      expect(subscriptions.detachAutoRenew).toHaveBeenCalledWith('obuna-1');
      expect(queue.add).not.toHaveBeenCalled();
      expect(result.renewed).toBe(1);
    });

    it('sotuvdan olingan tarif **voris** tarifda yangilanadi (B3)', async () => {
      // Qaror 2026-12-12: Gold/Silver olib tashlanadi, obunachi muddati
      // tugaguncha eski tarifda qoladi, yangilash esa yangi tarifga
      // o'tadi. Ilgari skaner bunday obunani to'xtatib qo'yardi.
      const { service, subscriptions, pay } = build();
      subscriptions.findDueForRenewal.mockResolvedValue([sub()]);
      subscriptions.resolveRenewalPlan.mockResolvedValue({
        id: 'yangi-yillik',
        name: { uz: 'Yillik' },
        price: 169_999,
      });

      const result = await service.runDailyScan();

      expect(subscriptions.prepareRenewal).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'obuna-1' }),
        'yangi-yillik',
      );
      expect(pay.pay).toHaveBeenCalled();
      expect(result.renewed).toBe(1);
    });

    it('vorisi yo‘q sotilmaydigan tarif uchun pul yechilmaydi', async () => {
      const { service, subscriptions, pay, queue } = build();
      subscriptions.findDueForRenewal.mockResolvedValue([sub()]);
      subscriptions.resolveRenewalPlan.mockResolvedValue(null);

      const result = await service.runDailyScan();

      expect(pay.pay).not.toHaveBeenCalled();
      expect(subscriptions.prepareRenewal).not.toHaveBeenCalled();
      expect(subscriptions.detachAutoRenew).toHaveBeenCalledWith('obuna-1');
      expect(sentCodes(queue)).toEqual([RENEW_FAILED_TEMPLATE]);
      expect(result.stopped).toBe(1);
    });

    it('mavjud `PENDING` qator qayta ishlatiladi (yangi yaratilmaydi)', async () => {
      const { service, subscriptions } = build();
      subscriptions.findDueForRenewal.mockResolvedValue([sub()]);

      await service.runDailyScan();
      expect(subscriptions.prepareRenewal).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'obuna-1' }),
        'tarif-1',
      );
    });

    it("natija noma'lum bo'lsa bayroq o'chirilmaydi (ertaga davom etadi)", async () => {
      const { service, subscriptions, pay, queue } = build();
      subscriptions.findDueForRenewal.mockResolvedValue([sub()]);
      pay.pay.mockResolvedValue({ receiptId: 'chek-1', state: 2, isPaid: false, isPending: true });

      const result = await service.runDailyScan();

      expect(result.pending).toBe(1);
      expect(subscriptions.detachAutoRenew).not.toHaveBeenCalled();
      expect(subscriptions.recordRenewalFailure).not.toHaveBeenCalled();
      // "Yangilandi" ham, "yangilanmadi" ham yuborilmaydi.
      expect(queue.add).not.toHaveBeenCalled();
      expect(result.renewed).toBe(0);
    });

    it("to'lov rad etilsa urinish yoziladi, xabar hali yuborilmaydi", async () => {
      const { service, subscriptions, pay, queue } = build();
      subscriptions.findDueForRenewal.mockResolvedValue([sub()]);
      pay.pay.mockRejectedValue(
        new HttpException({ code: 'PAYME_PAYMENT_DECLINED' }, HttpStatus.PAYMENT_REQUIRED),
      );

      const result = await service.runDailyScan();

      expect(subscriptions.recordRenewalFailure).toHaveBeenCalledWith('obuna-1', 3);
      expect(result.failed).toBe(1);
      // Har kungi "to'lov amalga oshmadi" uchta bildirishnoma bo'lardi.
      expect(queue.add).not.toHaveBeenCalled();
    });

    it('chegaraga yetganda bir marta xabar beriladi', async () => {
      const { service, subscriptions, pay, queue } = build();
      subscriptions.findDueForRenewal.mockResolvedValue([sub()]);
      subscriptions.recordRenewalFailure.mockResolvedValue({ attempts: 3, disabled: true });
      pay.pay.mockRejectedValue(new Error('karta bloklangan'));

      await service.runDailyScan();

      expect(sentCodes(queue)).toEqual([RENEW_FAILED_TEMPLATE]);
    });

    it("bittasidagi xato qolganlarini to'xtatmaydi", async () => {
      const { service, subscriptions, pay } = build();
      subscriptions.findDueForRenewal.mockResolvedValue([
        sub({ id: 'obuna-1' }),
        sub({ id: 'obuna-2' }),
      ]);
      pay.pay
        .mockRejectedValueOnce(new Error('tarmoq'))
        .mockResolvedValueOnce({ receiptId: 'chek-2', state: 4, isPaid: true, isPending: false });

      const result = await service.runDailyScan();

      expect(result).toMatchObject({ failed: 1, renewed: 1 });
    });

    it('`prepareRenewal` yiqilsa ham urinish hisoblanadi', async () => {
      const { service, subscriptions } = build();
      subscriptions.findDueForRenewal.mockResolvedValue([sub()]);
      subscriptions.prepareRenewal.mockRejectedValue(new Error('baza'));

      const result = await service.runDailyScan();

      expect(result.failed).toBe(1);
      expect(subscriptions.recordRenewalFailure).toHaveBeenCalled();
    });
  });

  describe('qamrov oynasi', () => {
    it('tugash KUNI oxirigacha olinadi (kirishda oraliq qolmasin)', async () => {
      // Soat 03:00 da tugaydigan obuna 10:00 gacha kirishsiz
      // qolmasligi kerak: skaner kuniga bir marta ishlaydi.
      const { service, subscriptions } = build();

      await service.runDailyScan(new Date('2026-11-05T05:00:00Z'));

      const [dueUntil] = subscriptions.findDueForRenewal.mock.calls[0];
      // 2026-11-05 Toshkent kunining oxiri = 2026-11-05T18:59:59.999Z.
      expect(dueUntil.toISOString()).toBe('2026-11-05T18:59:59.999Z');
      // Kartasi yo'qlar ham shu oyna bo'yicha.
      expect(subscriptions.findAutoRenewWithoutCard.mock.calls[0][0]).toEqual(dueUntil);
    });
  });

  describe('eslatma', () => {
    it('tugashidan `reminderDays` kun oldin yuboriladi', async () => {
      const { service, subscriptions, queue } = build();
      subscriptions.findRenewalReminders.mockResolvedValue([sub()]);

      const result = await service.runDailyScan(new Date('2026-11-05T08:00:00Z'));

      expect(result.reminders).toBe(1);
      expect(sentCodes(queue)).toEqual([RENEW_SOON_TEMPLATE]);
      const [dayStart, dayEnd] = subscriptions.findRenewalReminders.mock.calls[0];
      // 2026-11-08 Toshkent kunining boshi = 2026-11-07T19:00:00Z.
      expect(dayStart.toISOString()).toBe('2026-11-07T19:00:00.000Z');
      expect(dayEnd.toISOString()).toBe('2026-11-08T19:00:00.000Z');
    });

    it("oyna Toshkent kuni bo'yicha kesiladi (UTC bo'yicha emas)", async () => {
      // Soat 05:00 dan oldin tugaydigan obunalar UTC bo'yicha kesilsa
      // bir kun oldin hisoblanardi.
      const { service, subscriptions } = build();
      await service.runDailyScan(new Date('2026-11-05T23:30:00Z'));

      const [dayStart] = subscriptions.findRenewalReminders.mock.calls[0];
      // 2026-11-06 04:30 Toshkent + 3 kun = 2026-11-09 kuni.
      expect(dayStart.toISOString()).toBe('2026-11-08T19:00:00.000Z');
    });

    it("xabar o'zgaruvchilari: tarif ko'p tilli, summa va sana", async () => {
      const { service, subscriptions, queue } = build();
      subscriptions.findRenewalReminders.mockResolvedValue([sub()]);

      await service.runDailyScan(new Date('2026-11-05T08:00:00Z'));

      expect((queue.add as jest.Mock).mock.calls[0]).toEqual([
        TEMPLATE_SEND_JOB,
        {
          code: RENEW_SOON_TEMPLATE,
          userId: 'foydalanuvchi-1',
          vars: {
            plan: { uz: 'Gold 1 oy' },
            amount: 49_000,
            // `expiresAt` = 2026-11-05T10:00Z → Toshkentda 15:00, 05.11.
            date: '05.11.2026',
            days: 3,
          },
        },
      ]);
    });

    it("tarif o'chirilgan bo'lsa xabar yuborilmaydi", async () => {
      // Nomsiz "{plan} obunasi…" matni chiqib qolmasligi kerak.
      const { service, subscriptions, queue } = build();
      subscriptions.findRenewalReminders.mockResolvedValue([sub()]);
      subscriptions.planForNotice.mockResolvedValue(null);

      const result = await service.runDailyScan();

      expect(queue.add).not.toHaveBeenCalled();
      expect(result.reminders).toBe(0);
    });

    it("Redis yo'q bo'lsa yangilash to'xtamaydi", async () => {
      const { service, subscriptions, queue } = build();
      subscriptions.findDueForRenewal.mockResolvedValue([sub()]);
      (queue.add as jest.Mock).mockRejectedValue(new Error('redis'));

      const result = await service.runDailyScan();

      expect(result.renewed).toBe(1);
      expect(logError).toHaveBeenCalled();
    });
  });

  describe('kartasi yo`q obunalar', () => {
    it("pul yechishga urinilmaydi, bayroq o'chiriladi va xabar beriladi", async () => {
      const { service, subscriptions, pay, queue } = build();
      subscriptions.findAutoRenewWithoutCard.mockResolvedValue([sub({ renewCardId: null })]);

      const result = await service.runDailyScan();

      expect(pay.pay).not.toHaveBeenCalled();
      expect(subscriptions.detachAutoRenew).toHaveBeenCalledWith('obuna-1');
      expect(sentCodes(queue)).toEqual([RENEW_FAILED_TEMPLATE]);
      expect(result.stopped).toBe(1);
    });
  });
});
