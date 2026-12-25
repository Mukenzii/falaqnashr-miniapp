import { ConfigService } from '@nestjs/config';
import { ServiceUnavailableException } from '@nestjs/common';
import { Logger } from '@nestjs/common';
import { createPaymentProvider } from './payment.module';
import { DisabledPaymentProvider } from './disabled-payment.provider';
import { MockPaymentProvider } from './mock-payment.provider';

describe('DisabledPaymentProvider', () => {
  it("to'lovni rad etadi va loglaydi", () => {
    const log = jest.spyOn(Logger.prototype, 'error').mockImplementation();

    expect(() =>
      new DisabledPaymentProvider().charge({ userId: 'u1', amount: 100, description: 'x' }),
    ).toThrow(ServiceUnavailableException);
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });
});

describe('MockPaymentProvider', () => {
  it('har doim muvaffaqiyat qaytaradi — shuning uchun prodda ishlatilmaydi', async () => {
    const log = jest.spyOn(Logger.prototype, 'log').mockImplementation();

    const result = await new MockPaymentProvider().charge({
      userId: 'u1',
      amount: 419988,
      description: 'subscription:p-gold',
    });

    expect(result.success).toBe(true);
    log.mockRestore();
  });
});

describe('createPaymentProvider', () => {
  let warn: jest.SpyInstance;

  beforeEach(() => {
    warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
  });
  afterEach(() => warn.mockRestore());

  const pick = (env?: string) =>
    createPaymentProvider({ get: () => env } as unknown as ConfigService);

  it("productionda to'lov provayderi o'chiq bo'ladi", () => {
    expect(pick('production')).toBeInstanceOf(DisabledPaymentProvider);
    expect(warn).not.toHaveBeenCalled();
  });

  it.each(['development', 'test'])('%s da mock ishlatiladi', (env) => {
    expect(pick(env)).toBeInstanceOf(MockPaymentProvider);
  });

  // Fail-closed: shart "production emas" bo'lganda NODE_ENV berilmasa yoki
  // noto'g'ri bo'lsa prodda mock to'lov jimgina yonib ketardi.
  it.each([undefined, '', 'staging', 'prod', 'PRODUCTION'])(
    "noma'lum muhitda (%s) ham o'chiq",
    (env) => {
      expect(pick(env)).toBeInstanceOf(DisabledPaymentProvider);
    },
  );

  it('mock yoqilganda ogohlantirish loglanadi', () => {
    pick('development');
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('NODE_ENV=development'));
  });
});
