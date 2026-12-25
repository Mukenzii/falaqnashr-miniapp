import { ConfigService } from '@nestjs/config';
import { PaymeOrderService } from './payme-order.service';
import { PaymeOrderType } from './payme-order-type.enum';
import { PaymeError } from './payme-error';

/** Payme ↔ sovg'a obunasi (B13). */
describe('PaymeOrderService — sovg‘a buyurtmasi', () => {
  const info = (status: string) => ({
    userId: 'buyer',
    amountSom: 169_999,
    status,
    title: "Sovg'a: Yillik",
    mxikCode: null,
    packageCode: null,
    vatPercent: null,
  });

  function build(opts: { status?: string; planSold?: boolean } = {}) {
    const gifts = {
      getPaymentInfo: jest.fn().mockResolvedValue(info(opts.status ?? 'PENDING')),
      isPlanStillSold: jest.fn().mockResolvedValue(opts.planSold ?? true),
      markPaidByProvider: jest.fn(),
      revokeByProvider: jest.fn(),
    };
    const nothing = { getPaymentInfo: jest.fn().mockResolvedValue(null) };
    const service = new PaymeOrderService(
      { get: () => undefined } as unknown as ConfigService,
      nothing as never,
      nothing as never,
      {} as never,
      { manager: {} } as never,
      gifts as never,
    );
    return { service, gifts };
  }

  it('turi berilmasa ham topiladi (avto-aniqlash)', async () => {
    await expect(build().service.resolveOrder('g1')).resolves.toMatchObject({
      type: PaymeOrderType.GIFT,
      userId: 'buyer',
      amountSom: 169_999,
    });
  });

  it('to‘langan sovg‘a — "allaqachon to‘langan"', async () => {
    await expect(
      build({ status: 'PAID' }).service.resolveOrder('g1', PaymeOrderType.GIFT),
    ).rejects.toBeInstanceOf(PaymeError);
  });

  it('tarif sotuvdan olingan — to‘lanmaydi', async () => {
    await expect(
      build({ planSold: false }).service.resolveOrder('g1', PaymeOrderType.GIFT),
    ).rejects.toBeInstanceOf(PaymeError);
  });

  it('fulfillment va qaytarish sovg‘a servisiga boradi', async () => {
    const { service, gifts } = build();

    await service.markPaid(PaymeOrderType.GIFT, 'g1', 'pm-1');
    await service.revoke(PaymeOrderType.GIFT, 'g1');

    expect(gifts.markPaidByProvider).toHaveBeenCalledWith('g1', 'pm-1');
    expect(gifts.revokeByProvider).toHaveBeenCalledWith('g1');
  });
});
