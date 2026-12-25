import { PromoCodesService } from './promo-codes.service';
import { PromoType, PromoAppliesTo, PromoRedemptionKind } from './promo-code.enum';
import { discountAmount } from './promo-code.rules';
import { PromoRedemption } from './promo-redemption.entity';

/**
 * Promokodni to'lovga ulash (B1, qaror 2026-12-12).
 *
 * Ikki narsa qotiriladi:
 *  1. chegirma **pastki chegaradan** pastga tushirmaydi — promokod
 *     tarifning o'z chegirmasi ustiga qo'shiladi, demak himoya kerak;
 *  2. narx **serverda** aniqlanadi va buyurtmaga band qilinadi.
 */

describe('Chegirma pastki chegarasi', () => {
  it('chegarasiz — odatdagi hisob', () => {
    expect(discountAmount(169_999, PromoType.PERCENT, 50, null)).toBe(85_000);
  });

  it('chegara yakuniy narxni ushlab qoladi', () => {
    // 50% → 85 000 bo'lardi, chegara 120 000 → chegirma 49 999.
    expect(discountAmount(169_999, PromoType.PERCENT, 50, 120_000)).toBe(49_999);
  });

  it("narx chegaradan past bo'lsa chegirma berilmaydi", () => {
    // Chegara narxni **oshirmaydi**, faqat chegirmani nolga tushiradi.
    expect(discountAmount(100_000, PromoType.PERCENT, 30, 120_000)).toBe(0);
  });

  it('qat’iy summa ham chegaradan o‘tmaydi', () => {
    expect(discountAmount(169_999, PromoType.FIXED, 100_000, 120_000)).toBe(49_999);
  });

  it('chegara narxga teng bo‘lsa chegirma nol', () => {
    expect(discountAmount(120_000, PromoType.PERCENT, 10, 120_000)).toBe(0);
  });
});

describe('PromoCodesService.reserve', () => {
  const promo = {
    id: 'promo-1',
    code: 'FALAQ50',
    type: PromoType.PERCENT,
    value: 50,
    appliesTo: PromoAppliesTo.SUBSCRIPTION,
    planIds: [],
    tierCodes: [],
    isActive: true,
    validFrom: null,
    validUntil: null,
    maxRedemptions: null,
    maxPerUser: null,
    minFinalAmount: 120_000,
    firstPurchaseOnly: false,
    ownerUserId: null,
  };

  const insert = jest.fn();
  const managerFindOne = jest.fn();
  const managerUpdate = jest.fn();

  // Tranzaksiya ichidagi o'qishlar ham **shu** `manager` orqali
  // ketadi: aks holda qulfni ushlab turgan so'rov ikkinchi ulanishni
  // kutib qolardi (kod review, 2026-12-12).
  const manager = {
    findOne: managerFindOne,
    insert,
    update: managerUpdate,
    getRepository: () => ({
      count: jest.fn().mockResolvedValue(0),
      findOne: jest.fn().mockResolvedValue({ id: 'plan-1', price: 169_999, isActive: true }),
    }),
  } as never;

  function build() {
    return new PromoCodesService(
      {} as never,
      { count: jest.fn().mockResolvedValue(0) } as never,
      {
        findOne: jest.fn().mockResolvedValue({ id: 'plan-1', price: 169_999, isActive: true }),
      } as never,
      {} as never,
      { count: jest.fn().mockResolvedValue(0) } as never,
      { count: jest.fn().mockResolvedValue(0) } as never,
      {} as never,
      {} as never,
      {} as never,
    );
  }

  beforeEach(() => {
    jest.resetAllMocks();
    managerFindOne.mockResolvedValue(promo);
  });

  it('narxni tarifdan oladi va chegarani qo‘llaydi', async () => {
    const reservation = await build().reserve(
      'u-1',
      {
        code: 'FALAQ50',
        kind: PromoRedemptionKind.SUBSCRIPTION,
        targetId: 'plan-1',
        orderId: 'order-1',
      },
      manager,
    );

    expect(reservation).toEqual({
      promoCodeId: 'promo-1',
      orderAmount: 169_999,
      discountAmount: 49_999,
      finalAmount: 120_000,
    });
  });

  it('promokod **kirish narxi** ustidan hisoblanadi (qaror 2026-12-12)', async () => {
    // Ro'yxatdan o'tgandan 3 kun ichida yillik 159 999 — promokod shu
    // narxdan, chegara (120 000) esa oxirida.
    const introManager = {
      ...(manager as object),
      getRepository: (entity: { name: string }) =>
        entity.name === 'User'
          ? { findOne: async () => ({ id: 'u-1', createdAt: new Date() }) }
          : entity.name === 'UserSubscription'
            ? { count: async () => 0 }
            : {
                count: jest.fn().mockResolvedValue(0),
                findOne: jest.fn().mockResolvedValue({
                  id: 'plan-1',
                  price: 169_999,
                  introPrice: 159_999,
                  introWindowHours: 72,
                  isActive: true,
                }),
              },
    } as never;

    const reservation = await build().reserve(
      'u-1',
      {
        code: 'FALAQ50',
        kind: PromoRedemptionKind.SUBSCRIPTION,
        targetId: 'plan-1',
        orderId: 'order-1',
      },
      introManager,
    );

    expect(reservation).toEqual({
      promoCodeId: 'promo-1',
      orderAmount: 159_999,
      discountAmount: 39_999,
      finalAmount: 120_000,
    });
  });

  it('o‘zining eski to‘lanmagan band qilishini bo‘shatadi', async () => {
    // Ilova har "To'lash" bosilishida yangi buyurtma yaratadi.
    // Bo'shatilmasa, checkout'ni yopib qaytgan odam o'z kodini
    // `maxPerUser` bilan o'zi bloklab qo'yardi.
    await build().reserve(
      'u-1',
      {
        code: 'FALAQ50',
        kind: PromoRedemptionKind.SUBSCRIPTION,
        targetId: 'plan-1',
        orderId: 'order-2',
      },
      manager,
    );

    expect(managerUpdate).toHaveBeenCalledWith(
      PromoRedemption,
      { promoCodeId: 'promo-1', userId: 'u-1', status: 'PENDING' },
      { status: 'FAILED' },
    );
  });

  it('nol summali band qilish rad etiladi', async () => {
    // Payme nol summali chekni qabul qilmaydi — bunday buyurtmani
    // hech kim to'lay olmaydi, kod esa band bo'lib qolardi.
    managerFindOne.mockResolvedValue({
      ...promo,
      type: PromoType.FIXED,
      value: 200_000,
      minFinalAmount: null,
    });

    await expect(
      build().reserve(
        'u-1',
        {
          code: 'FALAQ50',
          kind: PromoRedemptionKind.SUBSCRIPTION,
          targetId: 'plan-1',
          orderId: 'order-1',
        },
        manager,
      ),
    ).rejects.toThrow('promo.zero_final_amount');
    expect(insert).not.toHaveBeenCalled();
  });

  it('band qilish `PENDING` qator yozadi va buyurtmaga bog‘laydi', async () => {
    await build().reserve(
      'u-1',
      {
        code: 'FALAQ50',
        kind: PromoRedemptionKind.SUBSCRIPTION,
        targetId: 'plan-1',
        orderId: 'order-1',
      },
      manager,
    );

    expect(insert).toHaveBeenCalledWith(
      PromoRedemption,
      expect.objectContaining({
        promoCodeId: 'promo-1',
        userId: 'u-1',
        orderId: 'order-1',
        targetId: 'plan-1',
        orderAmount: 169_999,
        discountAmount: 49_999,
        finalAmount: 120_000,
        status: 'PENDING',
      }),
    );
  });

  it('promokod qatori **qulf bilan** o‘qiladi', async () => {
    await build().reserve(
      'u-1',
      {
        code: 'FALAQ50',
        kind: PromoRedemptionKind.SUBSCRIPTION,
        targetId: 'plan-1',
        orderId: 'order-1',
      },
      manager,
    );

    // Qulfsiz bir vaqtda kelgan ikki buyurtma `maxRedemptions` dan
    // oshib ketardi: limit "o'qib, keyin yozish" bilan tekshiriladi.
    expect(managerFindOne.mock.calls[0][1]).toMatchObject({
      lock: { mode: 'pessimistic_write' },
    });
  });
});

describe('Foydalanish holatlari', () => {
  const update = jest.fn();
  const service = () =>
    new PromoCodesService(
      {} as never,
      { update } as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
    );

  beforeEach(() => jest.resetAllMocks());

  it("to'lov o'tdi: faqat `PENDING` qator `PAID` bo'ladi", async () => {
    await service().markPaid('order-1', 'txn-9');

    // `PENDING` va `FAILED` ko'tariladi, `REFUNDED` esa yo'q:
    // qaytarilgan foydalanish takroriy webhook bilan qayta `PAID`
    // bo'lib qolmasin.
    const [where, patch] = update.mock.calls[0];
    expect(where.orderId).toBe('order-1');
    expect(JSON.stringify(where.status)).toContain('PENDING');
    expect(JSON.stringify(where.status)).toContain('FAILED');
    expect(JSON.stringify(where.status)).not.toContain('REFUNDED');
    expect(patch).toEqual({ status: 'PAID', paymentId: 'txn-9' });
  });

  it("to'lov o'tmadi: `PENDING` → `FAILED`, kod bo'shaydi", async () => {
    await service().markFailed('order-1');

    expect(update).toHaveBeenCalledWith(
      { orderId: 'order-1', status: 'PENDING' },
      { status: 'FAILED' },
    );
  });

  it('qaytarish `PAID` ni ham, `PENDING` ni ham oladi', async () => {
    await service().markRefunded('order-1');

    // Bekor qilish faollashtirish bilan poygaga tushishi mumkin —
    // o'shanda foydalanish hali `PENDING` bo'ladi.
    const [where] = update.mock.calls[0];
    expect(where.orderId).toBe('order-1');
    expect(JSON.stringify(where.status)).toContain('PENDING');
    expect(JSON.stringify(where.status)).toContain('PAID');
  });
});
