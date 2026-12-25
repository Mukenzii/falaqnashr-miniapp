import { BadRequestException, ForbiddenException, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PurchaseStatus } from '@modules/purchase/purchase-status.enum';
import { SubscriptionStatus } from '@modules/subscriptions/subscription-status.enum';
import { PaymentInfo } from '@modules/payment/payment-info.interface';
import { PaymeOrderService } from './payme-order.service';
import { PaymeOrderType } from './payme-order-type.enum';

/**
 * To'lov summasining sinov chegarasi (`PAYME_MAX_CHARGE_SOM`).
 *
 * Nega test kerak: Payme test kabineti yo'q muhitda sinov **haqiqiy
 * kassada va haqiqiy kartada** bo'ladi. "Kichik summa bilan sinaymiz"
 * degan kelishuv umidga tayanadi — jadvalda 299 999 so'mlik tarif
 * turadi. Chegara aynan shu tasodifni to'sadi, shuning uchun uning
 * ishlashi (va productionda **yo'qligi**) qotirilishi kerak.
 */
const USER = 'foydalanuvchi-1';
const ORDER = 'buyurtma-1';

function info(amountSom: number, status: string): PaymentInfo {
  return {
    userId: USER,
    amountSom,
    status,
    title: 'Gold 1 oy',
    mxikCode: null,
    packageCode: null,
    vatPercent: null,
  };
}

function build(maxChargeSom?: number) {
  const config = {
    get: (key: string) => (key === 'payme.subscribe.maxChargeSom' ? maxChargeSom : undefined),
  } as unknown as ConfigService;

  const subscriptions = {
    getPaymentInfo: jest.fn().mockResolvedValue(info(299_999, SubscriptionStatus.PENDING)),
    assertSubscriptionPayable: jest.fn(),
    introOrderOwner: jest.fn().mockResolvedValue(null),
  };
  const purchases = {
    getPaymentInfo: jest.fn().mockResolvedValue(info(299_999, PurchaseStatus.PENDING)),
    isBookStillSold: jest.fn().mockResolvedValue(true),
  };

  const promos = { markFailed: jest.fn() };

  const service = new PaymeOrderService(
    config,
    purchases as never,
    subscriptions as never,
    promos as never,
    { manager: {} } as never,
    { getPaymentInfo: jest.fn().mockResolvedValue(null) } as never,
  );
  return { service, subscriptions, purchases };
}

describe('PaymeOrderService — to‘lov summasi chegarasi', () => {
  let logWarn: jest.SpyInstance;

  beforeEach(() => {
    logWarn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
  });

  afterEach(() => logWarn.mockRestore());

  it('chegara berilmasa hech narsa to`smaydi (production)', async () => {
    const { service } = build(undefined);

    await expect(
      service.resolveOwnedPendingOrder(USER, PaymeOrderType.SUBSCRIPTION, ORDER),
    ).resolves.toMatchObject({ amountSom: 299_999 });
  });

  it('chegaradan oshgan summa chek yaratilishidan OLDIN rad etiladi', async () => {
    const { service } = build(1000);

    const err = await service
      .resolveOwnedPendingOrder(USER, PaymeOrderType.SUBSCRIPTION, ORDER)
      .catch((e) => e);

    expect(err).toBeInstanceOf(BadRequestException);
    expect(err.getResponse()).toMatchObject({ code: 'PAYME_AMOUNT_OVER_TEST_LIMIT' });
  });

  it('chegaraga teng summa o`tadi', async () => {
    const { service, subscriptions } = build(1000);
    subscriptions.getPaymentInfo.mockResolvedValue(info(1000, SubscriptionStatus.PENDING));

    await expect(
      service.resolveOwnedPendingOrder(USER, PaymeOrderType.SUBSCRIPTION, ORDER),
    ).resolves.toMatchObject({ amountSom: 1000 });
  });

  it('kitob xaridiga ham tegishli', async () => {
    const { service } = build(1000);

    await expect(
      service.resolveOwnedPendingOrder(USER, PaymeOrderType.BOOK, ORDER),
    ).rejects.toThrow(BadRequestException);
  });

  it('chegara 0 yoki manfiy bo`lsa o`chiq deb qaraladi', async () => {
    // Sozlamadagi xato to'lovni **to'smasligi** kerak: chegara
    // ixtiyoriy himoya, majburiy qoida emas.
    for (const value of [0, -5]) {
      const { service } = build(value);
      await expect(
        service.resolveOwnedPendingOrder(USER, PaymeOrderType.SUBSCRIPTION, ORDER),
      ).resolves.toBeDefined();
    }
  });

  it('egalik va holat tekshiruvi chegaradan OLDIN ishlaydi', async () => {
    // Boshqasining buyurtmasida summa oshkor bo'lmasligi kerak.
    const { service, subscriptions } = build(1000);
    subscriptions.getPaymentInfo.mockResolvedValue({
      ...info(299_999, SubscriptionStatus.PENDING),
      userId: 'boshqa-odam',
    });

    await expect(
      service.resolveOwnedPendingOrder(USER, PaymeOrderType.SUBSCRIPTION, ORDER),
    ).rejects.toThrow(ForbiddenException);
  });

  it('chegara yoqilganda ogohlantirish loglanadi', async () => {
    build(1000);
    expect(logWarn.mock.calls.flat().join(' ')).toContain('sinov tasmasi');
  });
});
