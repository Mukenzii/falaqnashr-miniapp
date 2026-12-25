import { Repository } from 'typeorm';
import { SubscriptionsService } from './subscriptions.service';
import { SubscriptionPlan } from './subscription-plan.entity';
import { UserSubscription } from './user-subscription.entity';
import { SubscriptionStatus } from './subscription-status.enum';
import { PromoRedemptionKind } from '@modules/promo-codes/promo-code.enum';

/**
 * Promokodli obuna buyurtmasi (B1, qaror 2026-12-12).
 *
 * Eng muhimi: **Payme qaysi summani oladi**. Chegirma buyurtmaga
 * yoziladi (`chargeAmount`), chek shundan quriladi va to'lov o'tganda
 * tushumga aynan shu summa tushadi — tarif narxi emas.
 */
describe('SubscriptionsService.subscribe — promokod', () => {
  const plan = {
    id: 'plan-1',
    price: 169_999,
    isActive: true,
    periodDays: 365,
    formats: null,
  } as unknown as SubscriptionPlan;

  const subSave = jest.fn(async (row: Record<string, unknown>) => ({ id: 'order-1', ...row }));
  const reserve = jest.fn();

  function build() {
    const promos = { reserve, markPaid: jest.fn(), markRefunded: jest.fn() } as never;
    return new SubscriptionsService(
      { findOne: jest.fn().mockResolvedValue(plan) } as unknown as Repository<SubscriptionPlan>,
      {
        find: jest.fn().mockResolvedValue([]),
        findOne: jest.fn().mockResolvedValue(null),
        create: (row: unknown) => row,
        save: subSave,
      } as unknown as Repository<UserSubscription>,
      {} as never,
      {
        transaction: async (cb: (m: unknown) => unknown) =>
          cb({
            create: (_entity: unknown, row: Record<string, unknown>) => ({
              id: 'order-1',
              ...row,
            }),
            save: subSave,
            getRepository: () => ({ findOne: async () => null, count: async () => 0 }),
          }),
      } as never,
      { get: () => [] } as never,
      {} as never,
      { get: async () => null } as never,
      { add: jest.fn() } as never,
      promos,
    );
  }

  beforeEach(() => {
    jest.resetAllMocks();
    subSave.mockImplementation(async (row: Record<string, unknown>) => ({
      id: 'order-1',
      ...row,
    }));
    reserve.mockResolvedValue({
      promoCodeId: 'promo-1',
      orderAmount: 169_999,
      discountAmount: 49_999,
      finalAmount: 120_000,
    });
  });

  it('kodsiz buyurtmada chegirma band qilinmaydi', async () => {
    const dto = await build().subscribe('u-1', { planId: 'plan-1' });
    // Javobda yechiladigan summa: chegirmasiz — tarif narxi.
    expect(dto.amount).toBe(169_999);

    expect(reserve).not.toHaveBeenCalled();
    expect(subSave.mock.calls[0][0]).toMatchObject({ status: SubscriptionStatus.PENDING });
    expect(subSave.mock.calls[0][0].chargeAmount).toBeUndefined();
  });

  it('kod bilan — yakuniy summa buyurtmaga yoziladi', async () => {
    const dto = await build().subscribe('u-1', { planId: 'plan-1', promoCode: 'FALAQ50' });

    // Band qilish **buyurtma id'si** bilan: to'lov o'tganda yoki
    // qaytarilganda aynan shu qator topiladi.
    expect(reserve).toHaveBeenCalledWith(
      'u-1',
      {
        code: 'FALAQ50',
        kind: PromoRedemptionKind.SUBSCRIPTION,
        targetId: 'plan-1',
        orderId: 'order-1',
      },
      expect.anything(),
    );

    const saved = subSave.mock.calls.at(-1)![0];
    expect(saved.chargeAmount).toBe(120_000);
    // Ilova shu summani `validate.finalPrice` bilan solishtiradi.
    expect(dto.amount).toBe(120_000);
    expect(saved.promoCodeId).toBe('promo-1');
  });

  it('kod yaroqsiz bo‘lsa buyurtma ham yaratilmaydi', async () => {
    // Tranzaksiya: band qilish yiqilsa buyurtma qatori ham qolmaydi,
    // aks holda foydalanuvchi to'liq narxni ko'rib hayron bo'lardi.
    reserve.mockRejectedValue(new Error('promo.exhausted'));

    await expect(
      build().subscribe('u-1', { planId: 'plan-1', promoCode: 'FALAQ50' }),
    ).rejects.toThrow('promo.exhausted');
  });
});

describe("promoCode maydoni — bo'sh qator promokodsiz buyurtma", () => {
  // Chiqib ketgan ilovalar kiritilmagan maydonni `""` qilib yuborishi
  // mumkin — `400` ular uchun to'lovni butunlay yopardi.
  const planId = '6f1c2a5e-8d3b-4c7a-9e2f-1b4d6a8c0e3f';

  async function parse<T extends object>(cls: new () => T, body: Record<string, unknown>) {
    const { plainToInstance } = await import('class-transformer');
    const { validate } = await import('class-validator');
    const dto = plainToInstance(cls, body);
    return { dto: dto as T & { promoCode?: string }, errors: await validate(dto) };
  }

  it.each(['', '   '])('subscribe: %p — xatosiz, kod yo‘q', async (code) => {
    const { SubscribeDto } = await import('./dto/subscription.dto');
    const { dto, errors } = await parse(SubscribeDto, { planId, promoCode: code });
    expect(errors).toHaveLength(0);
    expect(dto.promoCode).toBeUndefined();
  });

  it.each(['', '   '])('purchases: %p — xatosiz, kod yo‘q', async (code) => {
    const { CreatePurchaseDto } = await import('@modules/purchase/dto/purchase.dto');
    const { dto, errors } = await parse(CreatePurchaseDto, { bookId: planId, promoCode: code });
    expect(errors.filter((e) => e.property === 'promoCode')).toHaveLength(0);
    expect(dto.promoCode).toBeUndefined();
  });

  it('kod kesiladi va katta harfga o‘tadi', async () => {
    const { SubscribeDto } = await import('./dto/subscription.dto');
    const { dto } = await parse(SubscribeDto, { planId, promoCode: ' sinov10 ' });
    expect(dto.promoCode).toBe('SINOV10');
  });
});

describe('SubscriptionsService.getPaymentInfo — chegirmali summa', () => {
  function build(sub: Partial<UserSubscription>) {
    return new SubscriptionsService(
      {
        findOne: jest.fn().mockResolvedValue({
          id: 'plan-1',
          price: 169_999,
          name: { uz: 'Yillik' },
          mxikCode: null,
          packageCode: null,
          vatPercent: null,
        }),
      } as unknown as Repository<SubscriptionPlan>,
      { findOne: jest.fn().mockResolvedValue(sub) } as unknown as Repository<UserSubscription>,
      {} as never,
      {} as never,
      { get: () => [] } as never,
      {} as never,
      { get: async () => null } as never,
      { add: jest.fn() } as never,
      { reserve: jest.fn() } as never,
    );
  }

  it('chegirmasiz buyurtmada tarif narxi olinadi', async () => {
    const info = await build({
      id: 'order-1',
      userId: 'u-1',
      planId: 'plan-1',
      chargeAmount: null,
      status: SubscriptionStatus.PENDING,
    }).getPaymentInfo('order-1');

    expect(info?.amountSom).toBe(169_999);
  });

  it('chegirmali buyurtmada Payme shu summani oladi', async () => {
    const info = await build({
      id: 'order-1',
      userId: 'u-1',
      planId: 'plan-1',
      chargeAmount: 120_000,
      status: SubscriptionStatus.PENDING,
    }).getPaymentInfo('order-1');

    expect(info?.amountSom).toBe(120_000);
  });
});
