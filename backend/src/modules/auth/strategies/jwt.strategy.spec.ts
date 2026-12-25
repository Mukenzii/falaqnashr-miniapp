import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { RedisService } from '@redis';
import { JwtStrategy } from './jwt.strategy';
import { JwtPayload } from '@common/interfaces';
import { Role } from '@common/enums';

const config = { get: () => 'test-secret' } as unknown as ConfigService;
const payload: JwtPayload = { sub: 'u1', role: Role.USER, deviceId: 'd1' };

describe('JwtStrategy denylist', () => {
  it("denylist'da bo'lmasa payload'dan foydalanuvchi quriladi (DB'siz)", async () => {
    const redis = { get: jest.fn().mockResolvedValue(null) } as unknown as RedisService;
    const strategy = new JwtStrategy(config, redis);
    await expect(strategy.validate(payload)).resolves.toEqual({
      id: 'u1',
      role: Role.USER,
      deviceId: 'd1',
    });
  });

  it("denylist'da bo'lsa 401", async () => {
    const redis = { get: jest.fn().mockResolvedValue('1') } as unknown as RedisService;
    const strategy = new JwtStrategy(config, redis);
    await expect(strategy.validate(payload)).rejects.toBeInstanceOf(UnauthorizedException);
  });
});
