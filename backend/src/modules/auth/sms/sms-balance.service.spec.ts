import { ConfigService } from '@nestjs/config';
import { TelegramAlertService } from '@common/telegram';
import { SmsBalanceProvider } from './sms.provider';
import { SmsBalanceService } from './sms-balance.service';

describe('SmsBalanceService', () => {
  const alert = jest.fn();
  const telegram = { alert } as unknown as TelegramAlertService;
  const config = { get: () => 200 } as unknown as ConfigService;

  const serviceWith = (balance: number | Error) =>
    new SmsBalanceService(
      {
        getBalance: jest.fn(() =>
          balance instanceof Error ? Promise.reject(balance) : Promise.resolve(balance),
        ),
      } as unknown as SmsBalanceProvider,
      telegram,
      config,
    );

  beforeEach(() => jest.clearAllMocks());

  it("qoldiq yetarli bo'lsa ogohlantirmaydi", async () => {
    await serviceWith(201).check();

    expect(alert).not.toHaveBeenCalled();
  });

  it('chegaraga tenglashganda ogohlantiradi', async () => {
    await serviceWith(200).check();

    expect(alert).toHaveBeenCalledTimes(1);
    const [key, , lines] = alert.mock.calls[0];
    expect(key).toBe('sms-balance-low');
    expect((lines as string[]).join(' ')).toContain('200');
  });

  it('qoldiq tugaganda ham ogohlantiradi', async () => {
    await serviceWith(0).check();

    expect(alert).toHaveBeenCalledTimes(1);
  });

  it("o'qish xatosini yutmaydi", async () => {
    await expect(serviceWith(new Error('401')).check()).rejects.toThrow('401');
    expect(alert).not.toHaveBeenCalled();
  });
});
