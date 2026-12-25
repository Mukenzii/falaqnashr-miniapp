import { AcornCode } from './acorn-code.enum';
import { DEFAULT_EARN_RULES } from './earn-rules';
import { SubscriptionAcornsService, subscriptionAcornsKey } from './subscription-acorns.service';

/**
 * Obuna xaridi uchun yong'oq (§6).
 *
 * Nega test: qoida (`SUBSCRIPTION_PURCHASED`, 100) `earnRules` da
 * bor edi, lekin uni **hech kim bermasdi** — ilova esa muvaffaqiyat
 * ekranida "+100 yong'oq" ni qattiq yozib qo'ygan. Miqdor qoidadan
 * o'qilishi kerak: admin uni o'zgartiradi.
 */
describe('SubscriptionAcornsService', () => {
  const rules = () => ({ ...DEFAULT_EARN_RULES });

  const make = (over: { rules?: any; awardByRule?: jest.Mock } = {}) => {
    const awardByRule =
      over.awardByRule ?? jest.fn().mockResolvedValue({ awarded: true, amount: 100 });
    const settings = { getEarnRules: jest.fn().mockResolvedValue(over.rules ?? rules()) };
    const service = new SubscriptionAcornsService(settings as never, { awardByRule } as never);
    return { service, awardByRule, settings };
  };

  it('qoidadagi miqdorni beradi va obuna id bo‘yicha idempotent', async () => {
    const { service, awardByRule } = make();

    const amount = await service.award('u-1', 's-1');

    expect(amount).toBe(100);
    expect(awardByRule).toHaveBeenCalledWith(
      expect.objectContaining({ code: AcornCode.SUBSCRIPTION_PURCHASED }),
      expect.objectContaining({
        userId: 'u-1',
        idempotencyKey: subscriptionAcornsKey('s-1'),
        meta: { subscriptionId: 's-1' },
      }),
    );
  });

  it('admin miqdorni o‘zgartirsa shu qiymat beriladi', async () => {
    const custom = rules();
    custom[AcornCode.SUBSCRIPTION_PURCHASED] = {
      ...custom[AcornCode.SUBSCRIPTION_PURCHASED],
      amount: 250,
    };
    const awardByRule = jest.fn().mockResolvedValue({ awarded: true, amount: 250 });
    const { service } = make({ rules: custom, awardByRule });

    expect(await service.award('u-1', 's-1')).toBe(250);
    expect(awardByRule.mock.calls[0][0].amount).toBe(250);
  });

  it('takroriy ishda 0 qaytadi (ledger kalitni rad etadi)', async () => {
    const { service } = make({
      awardByRule: jest.fn().mockResolvedValue({ awarded: false, amount: 0 }),
    });

    expect(await service.award('u-1', 's-1')).toBe(0);
  });

  it('qoida o‘chirilgan bo‘lsa yong‘oq berilmaydi', async () => {
    const disabled = rules();
    disabled[AcornCode.SUBSCRIPTION_PURCHASED] = {
      ...disabled[AcornCode.SUBSCRIPTION_PURCHASED],
      isActive: false,
    };
    // Qoidani `awardByRule` o'zi tekshiradi — xizmat uni shunchaki
    // uzatadi, aks holda qoida ikki joyda tekshirilardi.
    const awardByRule = jest.fn().mockResolvedValue({ awarded: false, amount: 0 });
    const { service } = make({ rules: disabled, awardByRule });

    expect(await service.award('u-1', 's-1')).toBe(0);
    expect(awardByRule.mock.calls[0][0].isActive).toBe(false);
  });
});
