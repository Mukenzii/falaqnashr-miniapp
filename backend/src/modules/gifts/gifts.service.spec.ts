import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { GiftsService } from './gifts.service';
import { GiftStatus } from './gift-status.enum';
import { generateGiftCode, normalizeGiftCode } from './gift-code';
import { SubscriptionGift } from './subscription-gift.entity';

/** Sovg'a obunasi (B13, taqdimot 3.1). */
describe('GiftsService', () => {
  const PLAN = {
    id: 'p-year',
    name: { uz: 'Yillik' },
    price: 169_999,
    periodDays: 365,
    periodMonths: 12,
    isActive: true,
  };
  const FUTURE = new Date(Date.now() + 86_400_000);
  const PAST = new Date(Date.now() - 86_400_000);

  const paidGift = (over: Partial<SubscriptionGift> = {}): SubscriptionGift =>
    ({
      id: 'g1',
      buyerId: 'buyer',
      planId: PLAN.id,
      amount: PLAN.price,
      status: GiftStatus.PAID,
      code: 'ABCD-EFGH-JKMN',
      recipientPhone: null,
      message: 'Tabriklayman!',
      redeemBy: FUTURE,
      redeemedSubscriptionId: null,
      ...over,
    }) as SubscriptionGift;

  function build(opts: { gift?: SubscriptionGift | null; userPhone?: string | null } = {}) {
    const gift = opts.gift === undefined ? paidGift() : opts.gift;
    const manager = {
      findOne: jest.fn(async (entity: unknown) =>
        entity === SubscriptionGift ? gift : (PLAN as never),
      ),
      save: jest.fn(async (row: unknown) => row),
      getRepository: () => ({ findOne: jest.fn().mockResolvedValue(PLAN) }),
    };
    const repo = {
      create: jest.fn((row: unknown) => row),
      save: jest.fn(async (row: object) => ({ id: 'g-new', ...row })),
      findOne: jest.fn().mockResolvedValue(gift),
      find: jest.fn().mockResolvedValue(gift ? [gift] : []),
    };
    const planRepo = {
      findOne: jest.fn().mockResolvedValue(PLAN),
      find: jest.fn().mockResolvedValue([PLAN]),
    };
    const userRepo = {
      findOne: jest.fn(async ({ where }: { where: { id?: string; phone?: string } }) =>
        where.phone ? { id: 'recipient' } : { id: where.id, phone: opts.userPhone ?? null },
      ),
      find: jest.fn().mockResolvedValue([{ id: 'buyer', fullName: 'Ali' }]),
    };
    const subscriptions = {
      grantGiftedPlan: jest.fn().mockResolvedValue({
        id: 's-gift',
        startsAt: new Date('2027-01-01'),
        expiresAt: new Date('2028-01-01'),
      }),
      revokeGiftedPlan: jest.fn(),
    };
    const notifications = { sendToUser: jest.fn().mockResolvedValue(true) };
    const dataSource = { transaction: jest.fn((fn: (m: unknown) => unknown) => fn(manager)) };
    const service = new GiftsService(
      repo as never,
      planRepo as never,
      userRepo as never,
      subscriptions as never,
      notifications as never,
      dataSource as never,
    );
    return { service, repo, planRepo, manager, subscriptions, notifications, gift };
  }

  describe('kod', () => {
    it('XXXX-XXXX-XXXX ko‘rinishida va normallashtirishdan o‘zgarmay o‘tadi', () => {
      const code = generateGiftCode();
      expect(code).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
      expect(normalizeGiftCode(code)).toBe(code);
    });

    it('kichik harf va defissiz kiritish qabul qilinadi, chalkash belgilar — yo‘q', () => {
      expect(normalizeGiftCode('abcd efgh jkmn')).toBe('ABCD-EFGH-JKMN');
      expect(normalizeGiftCode('ABCD-EFGH-JKM0')).toBeNull();
      expect(normalizeGiftCode('ABCD')).toBeNull();
    });
  });

  describe('xarid', () => {
    it('tarifning joriy narxi bilan PENDING sovg‘a', async () => {
      const { service, repo } = build();

      const dto = await service.create('buyer', {
        planId: PLAN.id,
        recipientPhone: '+998901234567',
      });

      expect(repo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          buyerId: 'buyer',
          amount: 169_999,
          status: GiftStatus.PENDING,
          recipientPhone: '+998901234567',
        }),
      );
      expect(dto).toMatchObject({ id: 'g-new', status: 'PENDING', amount: 169_999 });
    });

    it('faol bo‘lmagan tarif sovg‘a qilinmaydi', async () => {
      const { service, planRepo } = build();
      planRepo.findOne.mockResolvedValue({ ...PLAN, isActive: false });

      await expect(service.create('buyer', { planId: PLAN.id })).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });

    it('kod to‘qnashsa qayta uriniladi', async () => {
      const { service, repo } = build();
      repo.save
        .mockRejectedValueOnce(Object.assign(new Error('dup'), { code: '23505' }))
        .mockImplementationOnce(async (row: object) => ({ id: 'g-2', ...row }));

      await expect(service.create('buyer', { planId: PLAN.id })).resolves.toMatchObject({
        id: 'g-2',
      });
    });
  });

  describe('to‘lov', () => {
    it('PENDING → PAID, qabul muddati qo‘yiladi, oluvchiga xabar', async () => {
      const { service, manager, notifications } = build({
        gift: paidGift({ status: GiftStatus.PENDING, recipientPhone: '+998901234567' }),
      });

      await service.markPaidByProvider('g1', 'pm-1');

      expect(manager.save).toHaveBeenCalledWith(
        expect.objectContaining({ status: 'PAID', txnId: 'pm-1', redeemBy: expect.any(Date) }),
      );
      expect(notifications.sendToUser).toHaveBeenCalledWith(
        'recipient',
        'SYSTEM',
        expect.anything(),
        expect.objectContaining({ uz: expect.stringContaining('Ali') }),
      );
    });

    it('takroriy webhook — hech narsa qilmaydi', async () => {
      const { service, manager, notifications } = build();

      await service.markPaidByProvider('g1', 'pm-1');

      expect(manager.save).not.toHaveBeenCalled();
      expect(notifications.sendToUser).not.toHaveBeenCalled();
    });

    it('bildirishnoma xatosi to‘lovni buzmaydi', async () => {
      const { service, notifications } = build({
        gift: paidGift({ status: GiftStatus.PENDING, recipientPhone: '+998901234567' }),
      });
      notifications.sendToUser.mockRejectedValue(new Error('FCM'));

      await expect(service.markPaidByProvider('g1', 'pm-1')).resolves.toBeUndefined();
    });

    it('qaytarish: qabul qilingan sovg‘aning obunasi ham to‘xtaydi', async () => {
      const { service, manager, subscriptions } = build({
        gift: paidGift({ status: GiftStatus.REDEEMED, redeemedSubscriptionId: 's-gift' }),
      });

      await service.revokeByProvider('g1');

      expect(subscriptions.revokeGiftedPlan).toHaveBeenCalledWith('s-gift', manager);
      expect(manager.save).toHaveBeenCalledWith(expect.objectContaining({ status: 'REFUNDED' }));
    });

    it('Payme ma’lumoti: xaridor, snapshot summa, "Sovg‘a:" sarlavha', async () => {
      const { service } = build();

      await expect(service.getPaymentInfo('g1')).resolves.toMatchObject({
        userId: 'buyer',
        amountSom: 169_999,
        status: 'PAID',
        title: "Sovg'a: Yillik",
      });
    });
  });

  describe('qabul qilish', () => {
    it('havolali sovg‘a — oluvchiga obuna, sovg‘a REDEEMED', async () => {
      const { service, manager, subscriptions } = build({ userPhone: '+998907777777' });

      const result = await service.redeem('friend', 'abcd-efgh-jkmn');

      expect(subscriptions.grantGiftedPlan).toHaveBeenCalledWith('friend', PLAN.id, manager);
      expect(manager.save).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 'REDEEMED',
          redeemedById: 'friend',
          redeemedSubscriptionId: 's-gift',
        }),
      );
      expect(result.expiresAt).toEqual(new Date('2028-01-01'));
    });

    it('boshqa telefonga atalgan — 403', async () => {
      const { service, subscriptions } = build({
        gift: paidGift({ recipientPhone: '+998901234567' }),
        userPhone: '+998907777777',
      });

      await expect(service.redeem('friend', 'ABCD-EFGH-JKMN')).rejects.toBeInstanceOf(
        ForbiddenException,
      );
      expect(subscriptions.grantGiftedPlan).not.toHaveBeenCalled();
    });

    it.each([
      ['qabul qilingan', { status: GiftStatus.REDEEMED }],
      ['qaytarilgan', { status: GiftStatus.REFUNDED }],
      ['muddati o‘tgan', { redeemBy: PAST }],
    ])('%s sovg‘a — 400', async (_name, over) => {
      const { service } = build({ gift: paidGift(over) });

      await expect(service.redeem('friend', 'ABCD-EFGH-JKMN')).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });

    it('to‘lanmagan yoki noto‘g‘ri kod — bir xil 404', async () => {
      await expect(
        build({ gift: paidGift({ status: GiftStatus.PENDING }) }).service.redeem(
          'friend',
          'ABCD-EFGH-JKMN',
        ),
      ).rejects.toBeInstanceOf(NotFoundException);
      await expect(build().service.redeem('friend', 'yaroqsiz')).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });

  describe('oluvchi ekrani', () => {
    it('preview: jo‘natuvchi ismi va qabul qila olish', async () => {
      const { service } = build({
        gift: paidGift({ recipientPhone: '+998901234567' }),
        userPhone: '+998907777777',
      });

      // Boshqa raqamga atalgan: qabul qilolmaydi va shaxsiy ma'lumot ko'rinmaydi.
      await expect(service.preview('friend', 'ABCD-EFGH-JKMN')).resolves.toMatchObject({
        availability: 'AVAILABLE',
        canRedeem: false,
        senderName: null,
        message: null,
      });
    });

    it('preview: atalgan odamga jo‘natuvchi ismi va tabrik', async () => {
      const { service } = build({
        gift: paidGift({ recipientPhone: '+998901234567' }),
        userPhone: '+998901234567',
      });

      await expect(service.preview('friend', 'ABCD-EFGH-JKMN')).resolves.toMatchObject({
        canRedeem: true,
        senderName: 'Ali',
        message: 'Tabriklayman!',
      });
    });

    it('telefonsiz akkaunt — qabul qilinmagan sovg‘alar ro‘yxati bo‘sh', async () => {
      const { service, repo } = build({ userPhone: null });

      await expect(service.listReceived('friend')).resolves.toEqual([]);
      expect(repo.find).not.toHaveBeenCalled();
    });
  });

  describe('qaytarishda obuna davri (SubscriptionsService.revokeGiftedPlan)', () => {
    // Servisning o'zi emas, faqat shu metod — `this` sifatida bo'sh obyekt.
    const { SubscriptionsService } = jest.requireActual(
      '@modules/subscriptions/subscriptions.service',
    );

    it('sovg‘a to‘xtaydi, undan keyin navbatdagi obunalar qolgan kunlarga suriladi', async () => {
      const giftEnd = new Date(Date.now() + 100 * 86_400_000);
      const manager = {
        query: jest.fn(),
        findOne: jest.fn().mockResolvedValue({
          id: 's-gift',
          userId: 'friend',
          status: 'ACTIVE',
          startsAt: new Date(Date.now() - 86_400_000),
          expiresAt: giftEnd,
        }),
        update: jest.fn(),
      };

      await SubscriptionsService.prototype.revokeGiftedPlan.call({}, 's-gift', manager);

      expect(manager.update).toHaveBeenCalledWith(
        expect.anything(),
        { id: 's-gift' },
        expect.objectContaining({ status: 'CANCELLED' }),
      );
      const [sql, params] = manager.query.mock.calls[1];
      expect(sql).toContain('"startsAt" >= $5');
      // ~100 kun (sovg'aning qolgan qismi) — millisekundda.
      expect(params[0]).toBeGreaterThan(99 * 86_400_000);
      expect(params[0]).toBeLessThanOrEqual(100 * 86_400_000);
      expect(params.slice(1)).toEqual(['friend', 's-gift', 'ACTIVE', giftEnd]);
    });

    it('allaqachon bekor qilingan — hech narsa', async () => {
      const manager = {
        query: jest.fn(),
        findOne: jest.fn().mockResolvedValue({ id: 's-gift', status: 'CANCELLED' }),
        update: jest.fn(),
      };

      await SubscriptionsService.prototype.revokeGiftedPlan.call({}, 's-gift', manager);

      expect(manager.update).not.toHaveBeenCalled();
    });
  });
});
