// `jose` ESM-only — jest (CommonJS) yuklay olmaydi; bu testda ishlatilmaydi.
jest.mock('jose', () => ({}));

import { AuthService } from '@modules/auth/auth.service';

/**
 * Manba ro'yxatdan o'tishda yoziladi (B10).
 *
 * Eng muhim shart: manba **faqat yangi** akkauntga tushadi va
 * noto'g'ri qiymat ro'yxatdan o'tishni to'xtatmaydi.
 */
describe('Ro‘yxatdan o‘tish manbasi', () => {
  function build() {
    const store = new Map<string, string>();
    const redis = {
      get: jest.fn(async (k: string) => store.get(k) ?? null),
      set: jest.fn(async (k: string, v: string) => void store.set(k, v)),
      del: jest.fn(async (k: string) => void store.delete(k)),
    };
    const loginOrRegisterByPhone = jest
      .fn()
      .mockResolvedValue({ user: { id: 'u-1', language: 'uz' }, isNew: true });
    const findOrCreateBySocial = jest
      .fn()
      .mockResolvedValue({ user: { id: 'u-2', language: 'uz' }, isNew: false });
    const users = {
      findByPhone: jest.fn().mockResolvedValue(null),
      loginOrRegisterByPhone,
      findOrCreateBySocial,
      updateLanguage: jest.fn(),
    };
    const otp = {
      issue: jest.fn().mockResolvedValue('12345'),
      verify: jest.fn(),
      isTestPhone: jest.fn().mockReturnValue(true),
    };
    const service = new AuthService(
      {
        enforceDeviceLimit: jest.fn(),
        issueTokenPair: jest.fn().mockResolvedValue({ accessToken: 'a', refreshToken: 'r' }),
      } as never,
      users as never,
      otp as never,
      {
        verifyGoogle: jest.fn().mockResolvedValue({ provider: 'GOOGLE', providerId: 'g-1' }),
      } as never,
      redis as never,
      { add: jest.fn() } as never,
      { get: () => undefined } as never,
      { update: jest.fn() } as never,
      {
        assertWithinLimit: jest.fn(),
        withUserLock: (_u: string, fn: () => unknown) => fn(),
      } as never,
    );
    return { service, users, redis, loginOrRegisterByPhone, findOrCreateBySocial };
  }

  it('havoladan kelgan manba yangi akkauntga yoziladi', async () => {
    const { service, loginOrRegisterByPhone } = build();

    await service.requestOtp('+998901234567', 'Mirjalol', 'Instagram Dekabr');
    await service.verifyOtp('+998901234567', '12345');

    // Normalizatsiya qilingan shaklda: hisobot kodlar bo'yicha
    // guruhlanadi, `Instagram Dekabr` va `instagram-dekabr` bitta
    // kampaniya bo'lishi kerak.
    expect(loginOrRegisterByPhone).toHaveBeenCalledWith(
      '+998901234567',
      'Mirjalol',
      'instagram-dekabr',
    );
  });

  it('login (ism yo‘q) manbani saqlamaydi', async () => {
    // Mavjud foydalanuvchi boshqa havola bilan kirsa birinchi manba
    // o'zgarmasligi kerak.
    const { service, users, loginOrRegisterByPhone } = build();
    users.findByPhone.mockResolvedValue({ id: 'u-1' });

    await service.requestOtp('+998901234567', undefined, 'instagram-dekabr');
    await service.verifyOtp('+998901234567', '12345');

    expect(loginOrRegisterByPhone).toHaveBeenCalledWith('+998901234567', undefined, undefined);
  });

  it('noto‘g‘ri manba ro‘yxatdan o‘tishni to‘xtatmaydi', async () => {
    const { service, loginOrRegisterByPhone } = build();

    await service.requestOtp('+998901234567', 'Mirjalol', '---');
    await service.verifyOtp('+998901234567', '12345');

    expect(loginOrRegisterByPhone).toHaveBeenCalledWith('+998901234567', 'Mirjalol', undefined);
  });

  it('Google bilan kirishda ham manba o‘tadi', async () => {
    const { service, findOrCreateBySocial } = build();

    await service.loginWithGoogle('id-token', undefined, 'telegram-kanal');

    expect(findOrCreateBySocial).toHaveBeenCalledWith(expect.anything(), 'telegram-kanal');
  });
});

describe('Login javobidagi isNewUser', () => {
  it('servis bergan belgi javobga o‘tadi', async () => {
    const users = {
      loginOrRegisterByPhone: jest.fn().mockResolvedValue({ user: { id: 'u-1' }, isNew: true }),
      findOrCreateBySocial: jest.fn().mockResolvedValue({ user: { id: 'u-2' }, isNew: false }),
      updateLanguage: jest.fn(),
    };
    const store = new Map<string, string>();
    const service = new AuthService(
      {
        enforceDeviceLimit: jest.fn(),
        issueTokenPair: jest.fn().mockResolvedValue({ accessToken: 'a', refreshToken: 'r' }),
      } as never,
      users as never,
      { verify: jest.fn() } as never,
      {
        verifyGoogle: jest.fn().mockResolvedValue({ provider: 'GOOGLE', providerId: 'g' }),
      } as never,
      {
        get: jest.fn(async (k: string) => store.get(k) ?? null),
        del: jest.fn(),
      } as never,
      { add: jest.fn() } as never,
      { get: () => undefined } as never,
      { update: jest.fn() } as never,
      { withUserLock: (_u: string, fn: () => unknown) => fn() } as never,
    );

    expect((await service.verifyOtp('+998901234567', '12345')).isNewUser).toBe(true);
    expect((await service.loginWithGoogle('t')).isNewUser).toBe(false);
  });
});
