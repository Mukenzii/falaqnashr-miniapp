// `jose` is ESM-only, so jest (CommonJS) cannot load it; it is not used in this test.
jest.mock('jose', () => ({}));

import { NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthProvider, Role } from '@common/enums';
import { UsersService } from '@modules/users/users.service';
import { User } from '@modules/users/entities/user.entity';
import { RedisService } from '@redis';
import { AuthService } from './auth.service';
import { TokenService } from './token.service';
import { OtpService } from './otp.service';
import { SocialAuthService } from './social/social-auth.service';

describe('AuthService — Telegram', () => {
  const profile = {
    provider: AuthProvider.TELEGRAM,
    providerId: '987654321',
    email: null,
    fullName: 'Ali Valiyev',
  };
  const tgUser = { id: 'u1', role: Role.USER, telegramId: '987654321', isActive: true } as User;

  const findOrCreateBySocial = jest.fn();
  const findBySocial = jest.fn();
  const linkSocialAccount = jest.fn();
  const usersService = {
    findOrCreateBySocial,
    findBySocial,
    linkSocialAccount,
  } as unknown as UsersService;
  const verifyTelegram = jest.fn();
  const tokenService = {
    enforceDeviceLimit: jest.fn(),
    issueTokenPair: jest.fn().mockResolvedValue({ accessToken: 'a', refreshToken: 'r' }),
  } as unknown as TokenService;

  const service = new AuthService(
    tokenService,
    usersService,
    {} as OtpService,
    { verifyTelegram } as unknown as SocialAuthService,
    {} as RedisService,
    {} as never,
    { get: () => undefined } as unknown as ConfigService,
    { update: jest.fn() } as never,
    {
      assertWithinLimit: jest.fn(),
      withUserLock: (_u: string, fn: () => unknown) => fn(),
    } as never,
  );

  beforeEach(() => {
    jest.clearAllMocks();
    verifyTelegram.mockReturnValue(profile);
  });

  it('finds or creates the account by default and issues tokens', async () => {
    findOrCreateBySocial.mockResolvedValue({ user: tgUser, isNew: true });
    const result = await service.loginWithTelegram('init', 'device-12345', 'Instagram-Dekabr');
    expect(verifyTelegram).toHaveBeenCalledWith('init');
    expect(findOrCreateBySocial).toHaveBeenCalledWith(profile, expect.anything());
    expect(result.tokens.accessToken).toBe('a');
    expect(result.isNewUser).toBe(true);
  });

  it('createIfMissing=false: unlinked Telegram returns 404 TELEGRAM_NOT_LINKED and creates nothing', async () => {
    findBySocial.mockResolvedValue(null);
    const err = await service
      .loginWithTelegram('init', undefined, undefined, undefined, false)
      .catch((e) => e);
    expect(err).toBeInstanceOf(NotFoundException);
    expect(err.getResponse()).toMatchObject({ code: 'TELEGRAM_NOT_LINKED' });
    expect(findOrCreateBySocial).not.toHaveBeenCalled();
    expect(tokenService.issueTokenPair).not.toHaveBeenCalled();
  });

  it('createIfMissing=false: linked Telegram gets tokens', async () => {
    findBySocial.mockResolvedValue(tgUser);
    const result = await service.loginWithTelegram('init', undefined, undefined, undefined, false);
    expect(result.user.id).toBe('u1');
  });

  it('lets a signature error through without touching accounts', async () => {
    verifyTelegram.mockImplementation(() => {
      throw new Error('auth.telegram_auth_failed');
    });
    await expect(service.loginWithTelegram('bad')).rejects.toThrow('auth.telegram_auth_failed');
    expect(findOrCreateBySocial).not.toHaveBeenCalled();
  });

  it('linkWithTelegram links the verified profile to the current account', async () => {
    await service.linkWithTelegram('u1', 'init');
    expect(linkSocialAccount).toHaveBeenCalledWith('u1', profile);
  });
});
