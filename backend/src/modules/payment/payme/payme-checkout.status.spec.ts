import { ForbiddenException } from '@nestjs/common';
import { SubscriptionStatus } from '@modules/subscriptions/subscription-status.enum';
import { PurchaseStatus } from '@modules/purchase/purchase-status.enum';
import { subscriptionAcornsKey } from '@modules/gamification/subscription-acorns.service';
import { PaymeCheckoutService } from './payme-checkout.service';
import { PaymeOrderType } from './payme-order-type.enum';

/**
 * To'lov holati javobidagi `acornsAwarded` (§6).
 *
 * Ilova muvaffaqiyat ekranida "+100 yong'oq" ni **o'zida yozib
 * qo'ygan** edi: qoida admin panelidan o'zgaradi, ya'ni ko'rsatilgan
 * son yolg'on bo'lib qolardi.
 */
describe('PaymeCheckoutService — to‘lov holati', () => {
  const config = { get: () => undefined } as never;

  const make = (
    info: { userId: string; status: string } | null,
    awardedAmount = jest.fn().mockResolvedValue(100),
  ) => {
    const subscriptions = { getPaymentInfo: jest.fn().mockResolvedValue(info) };
    const purchases = { getPaymentInfo: jest.fn().mockResolvedValue(info) };
    const service = new PaymeCheckoutService(
      config,
      purchases as never,
      subscriptions as never,
      { awardedAmount } as never,
      // `getOwnedOrderStatus` buyurtma yechishga tegmaydi.
      {} as never,
      {} as never,
    );
    return { service, awardedAmount };
  };

  it('to‘langan obunada berilgan yong‘oq qaytadi', async () => {
    const { service, awardedAmount } = make({
      userId: 'u-1',
      status: SubscriptionStatus.ACTIVE,
    });

    const result = await service.getOwnedOrderStatus('u-1', PaymeOrderType.SUBSCRIPTION, 's-1');

    expect(result).toEqual({
      status: SubscriptionStatus.ACTIVE,
      isPaid: true,
      acornsAwarded: 100,
    });
    expect(awardedAmount).toHaveBeenCalledWith(subscriptionAcornsKey('s-1'));
  });

  it('hali to‘lanmagan buyurtmada ledger so‘ralmaydi', async () => {
    const { service, awardedAmount } = make({
      userId: 'u-1',
      status: SubscriptionStatus.PENDING,
    });

    const result = await service.getOwnedOrderStatus('u-1', PaymeOrderType.SUBSCRIPTION, 's-1');

    expect(result).toMatchObject({ isPaid: false, acornsAwarded: 0 });
    expect(awardedAmount).not.toHaveBeenCalled();
  });

  it('mukofot hali navbatda bo‘lsa 0 (ilova polling qiladi)', async () => {
    const { service } = make(
      { userId: 'u-1', status: SubscriptionStatus.ACTIVE },
      jest.fn().mockResolvedValue(0),
    );

    const result = await service.getOwnedOrderStatus('u-1', PaymeOrderType.SUBSCRIPTION, 's-1');

    expect(result.acornsAwarded).toBe(0);
  });

  it('kitob xaridida qoida yo‘q — doim 0', async () => {
    const { service, awardedAmount } = make({ userId: 'u-1', status: PurchaseStatus.PAID });

    const result = await service.getOwnedOrderStatus('u-1', PaymeOrderType.BOOK, 'b-1');

    expect(result).toMatchObject({ isPaid: true, acornsAwarded: 0 });
    expect(awardedAmount).not.toHaveBeenCalled();
  });

  it('boshqa odamning buyurtmasi — 403', async () => {
    const { service } = make({ userId: 'boshqa', status: SubscriptionStatus.ACTIVE });

    await expect(
      service.getOwnedOrderStatus('u-1', PaymeOrderType.SUBSCRIPTION, 's-1'),
    ).rejects.toThrow(ForbiddenException);
  });
});
