import { BadRequestException } from '@nestjs/common';
import { Repository } from 'typeorm';
import { SubscriptionsService } from './subscriptions.service';
import { SubscriptionPlan } from './subscription-plan.entity';
import { UserSubscription } from './user-subscription.entity';

/**
 * B3 + B4 (qaror 2026-12-12): kirish narxi buyurtmaga yoziladi va
 * sotuvdan olingan tarif voris tarifda yangilanadi.
 */
describe('Tarif: kirish narxi va voris', () => {
  const HOUR = 60 * 60 * 1000;

  function plan(over: Partial<SubscriptionPlan>): SubscriptionPlan {
    return {
      id: 'yillik',
      price: 169_999,
      isActive: true,
      periodDays: 365,
      formats: null,
      introPrice: null,
      introWindowHours: null,
      successorPlanId: null,
      ...over,
    } as unknown as SubscriptionPlan;
  }

  function build(
    plans: SubscriptionPlan[],
    user: { createdAt: Date } | null,
    paidCount = 0,
    order: Partial<UserSubscription> | null = null,
    subUpdate = jest.fn(),
  ) {
    const byId = new Map(plans.map((p) => [p.id, p]));
    const subSave = jest.fn(async (row: Record<string, unknown>) => ({ id: 'order-1', ...row }));
    const manager = {
      create: (_e: unknown, row: Record<string, unknown>) => ({ id: 'order-1', ...row }),
      save: subSave,
      getRepository: () => ({
        findOne: async () => (user ? { id: 'u-1', ...user } : null),
        count: async () => paidCount,
      }),
    };
    const service = new SubscriptionsService(
      {
        findOne: jest.fn(
          async ({ where }: { where: { id: string } }) => byId.get(where.id) ?? null,
        ),
      } as unknown as Repository<SubscriptionPlan>,
      {
        find: jest.fn().mockResolvedValue([]),
        findOne: jest.fn().mockResolvedValue(order),
        update: subUpdate,
      } as unknown as Repository<UserSubscription>,
      {} as never,
      { transaction: async (cb: (m: unknown) => unknown) => cb(manager), manager } as never,
      { get: () => [] } as never,
      {} as never,
      { get: async () => null } as never,
      { add: jest.fn() } as never,
      { reserve: jest.fn() } as never,
    );
    return { service, subSave };
  }

  describe('kirish narxi buyurtmaga yoziladi', () => {
    const yearly = plan({ introPrice: 159_999, introWindowHours: 72 });

    it('oyna ichida — 159 999', async () => {
      // Payme cheki `chargeAmount` dan quriladi: yozilmasa ilova
      // 159 999 ko'rsatib, 169 999 yechilardi.
      const { service, subSave } = build([yearly], {
        createdAt: new Date(Date.now() - 2 * HOUR),
      });

      await service.subscribe('u-1', { planId: 'yillik' });

      expect(subSave).toHaveBeenLastCalledWith(
        expect.objectContaining({ chargeAmount: 159_999, introPriceApplied: true }),
      );
    });

    it('oyna o‘tgach — asosiy narx (`chargeAmount` yozilmaydi)', async () => {
      const { service, subSave } = build([yearly], {
        createdAt: new Date(Date.now() - 100 * HOUR),
      });

      await service.subscribe('u-1', { planId: 'yillik' });

      expect(subSave).toHaveBeenCalledTimes(1);
      expect(subSave.mock.calls[0][0]).not.toHaveProperty('chargeAmount');
    });

    it('ilgari pulli obuna olgan bo‘lsa — asosiy narx', async () => {
      const { service, subSave } = build([yearly], { createdAt: new Date(Date.now() - HOUR) }, 1);

      await service.subscribe('u-1', { planId: 'yillik' });

      expect(subSave).toHaveBeenCalledTimes(1);
    });
  });

  describe('voris tarif', () => {
    it('sotuvdagi tarif — o‘zi', async () => {
      const { service } = build([plan({ id: 'gold' })], null);

      await expect(service.resolveRenewalPlan('gold')).resolves.toMatchObject({ id: 'gold' });
    });

    it('sotuvdan olingan — zanjirdagi birinchi faol tarif', async () => {
      const { service } = build(
        [
          plan({ id: 'silver', isActive: false, successorPlanId: 'gold' }),
          plan({ id: 'gold', isActive: false, successorPlanId: 'yillik' }),
          plan({ id: 'yillik' }),
        ],
        null,
      );

      await expect(service.resolveRenewalPlan('silver')).resolves.toMatchObject({ id: 'yillik' });
    });

    it('vorissiz yoki aylana zanjir — `null` (pul yechilmaydi)', async () => {
      const { service } = build(
        [
          plan({ id: 'a', isActive: false, successorPlanId: 'b' }),
          plan({ id: 'b', isActive: false, successorPlanId: 'a' }),
          plan({ id: 'c', isActive: false }),
        ],
        null,
      );

      await expect(service.resolveRenewalPlan('a')).resolves.toBeNull();
      await expect(service.resolveRenewalPlan('c')).resolves.toBeNull();
    });

    it('adminka aylana zanjirni saqlamaydi', async () => {
      const { service } = build(
        [plan({ id: 'a', successorPlanId: null }), plan({ id: 'b', successorPlanId: 'a' })],
        null,
      );

      await expect(service.update('a', { successorPlanId: 'b' })).rejects.toThrow(
        'subscription.successor_cycle',
      );
    });

    it('tarif o‘zining vorisi bo‘la olmaydi', async () => {
      const { service } = build([plan({ id: 'a' })], null);

      await expect(service.update('a', { successorPlanId: 'a' })).rejects.toThrow(
        BadRequestException,
      );
    });

    it('eslatma **yangi** tarif narxini aytadi', async () => {
      // Odamdan boshqa summa yechiladi — oldindan xabar berish shart.
      const { service } = build(
        [
          plan({ id: 'gold', isActive: false, successorPlanId: 'yillik', price: 299_999 }),
          plan({ id: 'yillik', price: 169_999, name: { uz: 'Yillik' } as never }),
        ],
        null,
      );

      await expect(service.planForNotice('gold')).resolves.toEqual({
        name: { uz: 'Yillik' },
        price: 169_999,
      });
    });
  });

  describe('kirish narxli buyurtma: haqiqiy holat', () => {
    const yearly = plan({ introPrice: 159_999, introWindowHours: 72 });
    const introOrder = {
      id: 'order-2',
      userId: 'u-1',
      planId: 'yillik',
      status: 'PENDING',
      chargeAmount: 159_999,
      introPriceApplied: true,
    } as unknown as UserSubscription;

    it('`getPaymentInfo` holatni **o‘zgartirmaydi** (tiklash shunga tayanadi)', async () => {
      // To'lovi o'tgan, lekin faollashmay qolgan kirish narxli buyurtma
      // keyinroq boshqa obuna olinganda ham tiklanishi kerak. To'lovdan
      // oldingi rad etish `PaymeOrderService.isIntroPriceSpent` da.
      const { service } = build([yearly], { createdAt: new Date() }, 1, introOrder);

      await expect(service.getPaymentInfo('order-2')).resolves.toMatchObject({
        status: 'PENDING',
        amountSom: 159_999,
      });
    });
  });

  it('o‘chirilgan voris — sotuvda emas (pul yechilmaydi)', async () => {
    // O'chirish `isActive` ga tegmaydi, `findPlanOrNull` esa
    // o'chirilganlarni ham o'qiydi.
    const { service } = build(
      [
        plan({ id: 'gold', isActive: false, successorPlanId: 'yillik' }),
        plan({ id: 'yillik', deletedAt: new Date() } as never),
      ],
      null,
    );

    await expect(service.resolveRenewalPlan('gold')).resolves.toBeNull();
  });

  it('qolib ketgan `PENDING` yangilash qatori voris tarifga ko‘chiriladi', async () => {
    // 1-kun: Gold yangilanishi yiqildi, PENDING qator qoldi. 2-kun: admin
    // Gold'ni sotuvdan oldi. Eski qator ishlatilsa — eski narx yechilardi.
    const subUpdate = jest.fn();
    const stale = { id: 'ren-1', planId: 'gold', status: 'PENDING' } as unknown as UserSubscription;
    const { service } = build([], null, 0, stale, subUpdate);

    const renewal = await service.prepareRenewal(
      { id: 'obuna-1', planId: 'gold' } as UserSubscription,
      'yillik',
    );

    expect(renewal.planId).toBe('yillik');
    expect(subUpdate).toHaveBeenCalledWith(
      { id: 'ren-1', status: 'PENDING' },
      { planId: 'yillik' },
    );
  });

  it('faollashgan yangilash qatoriga tegilmaydi', async () => {
    const subUpdate = jest.fn();
    const done = { id: 'ren-1', planId: 'gold', status: 'ACTIVE' } as unknown as UserSubscription;
    const { service } = build([], null, 0, done, subUpdate);

    await service.prepareRenewal({ id: 'obuna-1', planId: 'gold' } as UserSubscription, 'yillik');

    expect(subUpdate).not.toHaveBeenCalled();
  });
});
