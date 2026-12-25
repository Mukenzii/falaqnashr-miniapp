// `jose` ESM-only — jest (CommonJS) yuklay olmaydi; bu testda ishlatilmaydi.
jest.mock('jose', () => ({}));

import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcrypt';
import { Role } from '@common/enums';
import { UsersService } from '@modules/users/users.service';
import { User } from '@modules/users/entities/user.entity';
import { AuthService } from './auth.service';
import { TokenService } from './token.service';
import { OtpService } from './otp.service';
import { SocialAuthService } from './social/social-auth.service';
import { RedisService } from '@redis';
import { SmsProvider } from './sms/sms.provider';

describe('AuthService.loginAdmin', () => {
  const findByEmailWithPassword = jest.fn();
  const usersService = { findByEmailWithPassword } as unknown as UsersService;
  const tokenService = {
    enforceDeviceLimit: jest.fn(),
    issueTokenPair: jest.fn().mockResolvedValue({ accessToken: 'a', refreshToken: 'r' }),
  } as unknown as TokenService;
  const config = { get: () => undefined } as unknown as ConfigService;

  const service = new AuthService(
    tokenService,
    usersService,
    {} as OtpService,
    {} as SocialAuthService,
    {} as RedisService,
    {} as never,
    config,
    { update: jest.fn() } as never,
    {
      assertWithinLimit: jest.fn(),
      withUserLock: (_u: string, fn: () => unknown) => fn(),
    } as never,
  );

  const adminUser = async (over: Partial<User> = {}): Promise<User> =>
    ({
      id: 'u1',
      email: 'admin@falaq.uz',
      fullName: 'Admin',
      phone: null,
      role: Role.ADMIN,
      isActive: true,
      passwordHash: await bcrypt.hash('correct_password', 4),
      ...over,
    }) as User;

  beforeEach(() => findByEmailWithPassword.mockReset());

  it("to'g'ri email+parol bilan token beradi", async () => {
    findByEmailWithPassword.mockResolvedValue(await adminUser());
    const result = await service.loginAdmin('admin@falaq.uz', 'correct_password');
    expect(result.user.role).toBe(Role.ADMIN);
    expect(result.tokens.accessToken).toBe('a');
  });

  it("noto'g'ri parol — 401", async () => {
    findByEmailWithPassword.mockResolvedValue(await adminUser());
    await expect(service.loginAdmin('admin@falaq.uz', 'wrong_password')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it("oddiy USER admin login qila olmaydi (parol to'g'ri bo'lsa ham) — 401", async () => {
    findByEmailWithPassword.mockResolvedValue(await adminUser({ role: Role.USER }));
    await expect(service.loginAdmin('admin@falaq.uz', 'correct_password')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('bloklangan (isActive=false) admin — 401', async () => {
    findByEmailWithPassword.mockResolvedValue(await adminUser({ isActive: false }));
    await expect(service.loginAdmin('admin@falaq.uz', 'correct_password')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('akkaunt topilmasa — 401 (404 emas, enumeration himoyasi)', async () => {
    findByEmailWithPassword.mockResolvedValue(null);
    await expect(service.loginAdmin('yoq@falaq.uz', 'whatever_123')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });
});
