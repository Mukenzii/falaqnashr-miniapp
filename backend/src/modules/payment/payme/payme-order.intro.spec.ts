import { ConfigService } from '@nestjs/config';
import { ForbiddenException } from '@nestjs/common';
import { PaymeOrderService } from './payme-order.service';
import { PaymeOrderType } from './payme-order-type.enum';
import { PaymeError } from './payme-error';
import { SubscriptionStatus } from '@modules/subscriptions/subscription-status.enum';

/**
 * Kirish narxi faqat bitta buyurtmaga (B4, xavfsizlik review).
 *
 * Narx buyurtma yaratilganda hisoblanadi: oyna ichida N ta buyurtma
 * ochib, keyin hammasini 159 999 dan to'lash mumkin edi.
 */
describe('PaymeOrderService — kirish narxi bir marta', () => {
  const ORDER = 'order-2';

  function build(opts: {
    intro: boolean;
    hasPaid?: boolean;
    otherCompleted?: boolean;
    bookSold?: boolean;
  }) {
    const subscriptions = {
      getPaymentInfo: jest.fn().mockResolvedValue({
        userId: 'u-1',
        amountSom: 159_999,
        status: SubscriptionStatus.PENDING,
        title: 'Yillik',
        mxikCode: null,
        packageCode: null,
        vatPercent: null,
      }),
      assertSubscriptionPayable: jest.fn(),
      introOrderOwner: jest.fn().mockResolvedValue(opts.intro ? 'u-1' : null),
      hasPaidSubscription: jest.fn().mockResolvedValue(opts.hasPaid ?? false),
    };
    const query = jest.fn(async (sql: string, _params?: unknown[]) =>
      sql.includes('payme_transactions') && opts.otherCompleted ? [{ '?column?': 1 }] : [],
    );
    const manager = { query };
    const service = new PaymeOrderService(
      { get: () => undefined } as unknown as ConfigService,
      {
        isBookStillSold: jest.fn().mockResolvedValue(opts.bookSold ?? true),
        getPaymentInfo: jest.fn().mockResolvedValue({
          userId: 'u-1',
          amountSom: 19_999,
          status: 'PENDING',
          title: 'Kitob',
          mxikCode: null,
          packageCode: null,
          vatPercent: null,
        }),
      } as never,
      subscriptions as never,
      {} as never,
      { manager } as never,
      {} as never,
    );
    return { service, query, manager };
  }

  it('birinchi kirish narxli buyurtma — to‘lanadi', async () => {
    const { service } = build({ intro: true });

    await expect(service.resolveOrder(ORDER, PaymeOrderType.SUBSCRIPTION)).resolves.toMatchObject({
      amountSom: 159_999,
    });
  });

  it('pulli obuna paydo bo‘lgach — Payme Check/Create rad etadi', async () => {
    const { service } = build({ intro: true, hasPaid: true });

    await expect(service.resolveOrder(ORDER, PaymeOrderType.SUBSCRIPTION)).rejects.toBeInstanceOf(
      PaymeError,
    );
  });

  it('pulli obuna paydo bo‘lgach — checkout ham rad etadi', async () => {
    const { service } = build({ intro: true, hasPaid: true });

    await expect(
      service.resolveOwnedPendingOrder('u-1', PaymeOrderType.SUBSCRIPTION, ORDER),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('boshqa kirish narxli buyurtma uchun pul olingan (faollashish kutilmoqda) — rad', async () => {
    const { service } = build({ intro: true, otherCompleted: true });

    await expect(service.resolveOrder(ORDER, PaymeOrderType.SUBSCRIPTION)).rejects.toBeInstanceOf(
      PaymeError,
    );
  });

  it('Perform — foydalanuvchi bo‘yicha qulf ostida tekshiriladi', async () => {
    // Ikki to'lov bir necha soniya farq bilan kelsa, ikkinchisi
    // birinchisining `COMPLETED` yozuvini qulf bo'shagach ko'radi.
    const { service, query, manager } = build({ intro: true });

    await service.assertStillPayable(PaymeOrderType.SUBSCRIPTION, ORDER, manager as never);

    expect(query.mock.calls[0][0]).toContain('pg_advisory_xact_lock');
    expect(query.mock.calls[0][1]).toEqual(['intro-price:u-1']);
  });

  it('kirish narxisiz buyurtma va kitob — tekshirilmaydi', async () => {
    const { service, query, manager } = build({ intro: false, hasPaid: true });

    await service.assertStillPayable(PaymeOrderType.SUBSCRIPTION, ORDER, manager as never);
    await service.assertStillPayable(PaymeOrderType.BOOK, ORDER, manager as never);

    expect(query).not.toHaveBeenCalled();
  });

  it('kitob obunaga o‘tgan (B6) — ochiq turgan checkout to‘lanmaydi', async () => {
    // 09:58 da checkout ochildi, 10:00 da kitob obunaga o'tdi: obunada
    // bor kitob uchun 19 999 yechilmasin.
    const { service, manager } = build({ intro: false, bookSold: false });

    await expect(service.resolveOrder(ORDER, PaymeOrderType.BOOK)).rejects.toBeInstanceOf(
      PaymeError,
    );
    await expect(
      service.assertStillPayable(PaymeOrderType.BOOK, ORDER, manager as never),
    ).rejects.toBeInstanceOf(PaymeError);
  });
});
