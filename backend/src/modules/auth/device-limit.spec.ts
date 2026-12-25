// `jose` ESM-only — jest (CommonJS) yuklay olmaydi; bu testda ishlatilmaydi.
jest.mock('jose', () => ({}));

import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { DeviceLimitMode, DeviceLimitService } from './device-limit.service';
import { UserLockService } from './user-lock.service';
import { AuthService } from './auth.service';
import { RevokeReason } from './revoke-reason.enum';

/** Qurilma limiti: "Qurilmalar soni to'ldi" ekrani (B9, taqdimot 3.3). */
describe('Qurilma limiti — ASK rejimi', () => {
  const session = (id: string, deviceId: string | null, minutesAgo: number) => ({
    id,
    deviceId,
    createdAt: new Date(Date.now() - minutesAgo * 60_000),
  });

  function build(sessions: ReturnType<typeof session>[]) {
    const store = new Map<string, string>();
    const refreshRepo = {
      find: jest.fn(async ({ where }: any) =>
        where.id ? sessions.filter((s) => where.id._value.includes(s.id)) : sessions,
      ),
      update: jest.fn().mockResolvedValue({ affected: 1 }),
    };
    const deviceRepo = {
      update: jest.fn(),
      find: jest
        .fn()
        .mockResolvedValue([
          { deviceId: 'phone-a', platform: 'IOS', model: 'iPhone 13', lastSeenAt: new Date() },
        ]),
    };
    const redis = {
      set: jest.fn(async (k: string, v: string) => void store.set(k, v)),
      client: {
        // Login qulfi: SET NX + Lua bilan "o'zinikini" bo'shatish.
        get: jest.fn(async (k: string) => store.get(k) ?? null),
        set: jest.fn(async (k: string, v: string, ..._opts: unknown[]) => {
          if (store.has(k)) return null;
          store.set(k, v);
          return 'OK';
        }),
        eval: jest.fn(async (_lua: string, _n: number, k: string, token: string) => {
          if (store.get(k) !== token) return 0;
          store.delete(k);
          return 1;
        }),
        multi: () => {
          let key = '';
          const chain = {
            get: (k: string) => ((key = k), chain),
            del: () => chain,
            exec: async () => {
              const value = store.get(key) ?? null;
              store.delete(key);
              return [
                [null, value],
                [null, 1],
              ];
            },
          };
          return chain;
        },
      },
    };
    const limit = new DeviceLimitService(
      refreshRepo as never,
      deviceRepo as never,
      redis as never,
      new UserLockService(redis as never),
    );
    return { limit, refreshRepo, redis, deviceRepo };
  }

  const twoOthers = () => [session('s-a', 'phone-a', 5), session('s-b', 'phone-b', 60)];

  it('login qulfi: ikkinchi login birinchisi tugaguncha kutadi, keyin qulf bo‘shaydi', async () => {
    const { limit, redis } = build([]);
    const order: string[] = [];
    let releaseFirst!: () => void;
    const first = limit.withUserLock('u1', async () => {
      order.push('1:start');
      await new Promise<void>((resolve) => (releaseFirst = resolve));
      order.push('1:end');
    });
    await new Promise((resolve) => setImmediate(resolve));
    const second = limit.withUserLock('u1', async () => void order.push('2'));

    await new Promise((resolve) => setTimeout(resolve, 120));
    expect(order).toEqual(['1:start']);
    releaseFirst();
    await Promise.all([first, second]);

    expect(order).toEqual(['1:start', '1:end', '2']);
    expect(redis.client.eval).toHaveBeenCalledTimes(2);
  });

  it('login qulfi: `fn` xato bersa ham qulf bo‘shaydi', async () => {
    const { limit } = build([]);
    await expect(
      limit.withUserLock('u1', async () => {
        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');
    await expect(limit.withUserLock('u1', async () => 'ok')).resolves.toBe('ok');
  });

  it('login qulfi: qayta yuborilgan SET (javob yo‘qolgan) — qulf bizniki deb olinadi', async () => {
    const { limit, redis } = build([]);
    // Birinchi SET serverda bajarilgan, javob yo'qolgan; qayta yuborilgani null.
    redis.client.set.mockImplementationOnce(async (k: string, v: string) => {
      redis.client.get.mockResolvedValueOnce(v);
      return null;
    });

    await expect(limit.withUserLock('u1', async () => 'ok')).resolves.toBe('ok');
  });

  it('login qulfi: Redis ishlamasa — qulfsiz davom etadi (login to‘xtamaydi)', async () => {
    const { limit, redis } = build([]);
    redis.client.set.mockRejectedValueOnce(new Error('ECONNREFUSED'));

    await expect(limit.withUserLock('u1', async () => 'ok')).resolves.toBe('ok');
  });

  it('limit to‘lmagan — xato yo‘q', async () => {
    const { limit } = build([session('s-a', 'phone-a', 5)]);
    await expect(limit.assertWithinLimit('u1', 'phone-new', 2)).resolves.toBeUndefined();
  });

  it('shu qurilmaning o‘z sessiyasi sanalmaydi (qayta kirish)', async () => {
    const { limit } = build([session('s-a', 'phone-a', 5), session('s-c', 'phone-new', 9)]);
    await expect(limit.assertWithinLimit('u1', 'phone-new', 2)).resolves.toBeUndefined();
  });

  it('3-qurilma — 409 DEVICE_LIMIT, ro‘yxat va chipta, hech narsa bekor qilinmaydi', async () => {
    const { limit, refreshRepo } = build(twoOthers());

    const error = await limit.assertWithinLimit('u1', 'phone-new', 2).catch((e) => e);

    expect(error).toBeInstanceOf(ConflictException);
    const body = error.getResponse();
    expect(body.code).toBe('DEVICE_LIMIT');
    expect(body.details.maxDevices).toBe(2);
    expect(body.details.ticket).toEqual(expect.any(String));
    expect(body.details.devices).toEqual([
      expect.objectContaining({ sessionId: 's-a', model: 'iPhone 13', platform: 'IOS' }),
      expect.objectContaining({ sessionId: 's-b', model: null }),
    ]);
    expect(refreshRepo.update).not.toHaveBeenCalled();
  });

  it('chipta bir martalik', async () => {
    const { limit } = build(twoOthers());
    const error = await limit.assertWithinLimit('u1', 'phone-new', 2).catch((e) => e);
    const { ticket } = error.getResponse().details;

    await expect(limit.consumeTicket(ticket)).resolves.toEqual({
      userId: 'u1',
      deviceId: 'phone-new',
    });
    await expect(limit.consumeTicket(ticket)).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('chiqarish qurilma bo‘yicha va faqat o‘z sessiyalari, sabab DEVICE_LIMIT', async () => {
    const { limit, refreshRepo } = build(twoOthers());

    await limit.signOut('u1', ['s-b']);

    const [where, values] = refreshRepo.update.mock.calls[0];
    expect(where.userId).toBe('u1');
    expect(where.deviceId._value).toEqual(['phone-b']);
    expect(values.revokedReason).toBe(RevokeReason.DEVICE_LIMIT);
  });

  it('chiqarilgan qurilmaning push tokeni ham tozalanadi', async () => {
    const { limit, deviceRepo } = build(twoOthers());

    await limit.signOut('u1', ['s-b']);

    expect(deviceRepo.update).toHaveBeenCalledWith(expect.objectContaining({ userId: 'u1' }), {
      fcmToken: null,
    });
  });

  describe('AuthService', () => {
    function auth(assertWithinLimit = jest.fn()) {
      const tokenService = {
        enforceDeviceLimit: jest.fn(),
        issueTokenPair: jest.fn().mockResolvedValue({ accessToken: 'a', refreshToken: 'r' }),
      };
      const deviceLimit = {
        withUserLock: (_u: string, fn: () => unknown) => fn(),
        assertWithinLimit,
        consumeTicket: jest.fn().mockResolvedValue({ userId: 'u1', deviceId: 'phone-new' }),
        signOut: jest.fn(),
      };
      const users = {
        findActiveById: jest.fn().mockResolvedValue({ id: 'u1', role: 'USER', language: 'uz' }),
        updateLanguage: jest.fn(),
      };
      const service = new AuthService(
        tokenService as never,
        users as never,
        {} as never,
        {} as never,
        {} as never,
        {} as never,
        { get: (k: string) => (k === 'auth.maxDevices' ? 2 : undefined) } as never,
        {} as never,
        deviceLimit as never,
      );
      return { service, tokenService, deviceLimit, users };
    }

    it('maydon yuborilmasa (v1) — tekshiruv yo‘q, eski xatti-harakat', async () => {
      const { service, deviceLimit, tokenService } = auth();
      await service.issueTokensFor({ id: 'u1', role: 'USER' } as never, 'phone-new');
      expect(deviceLimit.assertWithinLimit).not.toHaveBeenCalled();
      expect(tokenService.enforceDeviceLimit).toHaveBeenCalled();
    });

    it('ASK — limit tekshiriladi', async () => {
      const { service, deviceLimit } = auth();
      await service.issueTokensFor(
        { id: 'u1', role: 'USER' } as never,
        'phone-new',
        DeviceLimitMode.ASK,
      );
      expect(deviceLimit.assertWithinLimit).toHaveBeenCalledWith('u1', 'phone-new', 2);
    });

    it('resolve: chipta → tanlangan qurilma chiqadi → tokenlar', async () => {
      const { service, deviceLimit } = auth();

      const result = await service.resolveDeviceLimit('t'.repeat(43), ['s-b']);

      expect(deviceLimit.signOut).toHaveBeenCalledWith('u1', ['s-b']);
      expect(deviceLimit.assertWithinLimit).toHaveBeenCalledWith('u1', 'phone-new', 2);
      expect(result.tokens).toEqual({ accessToken: 'a', refreshToken: 'r' });
    });

    it('resolve: shu orada bloklangan foydalanuvchi — 401', async () => {
      const { service, users, deviceLimit } = auth();
      users.findActiveById.mockResolvedValue(null);

      await expect(service.resolveDeviceLimit('t'.repeat(43), ['s-b'])).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
      expect(deviceLimit.signOut).not.toHaveBeenCalled();
    });
  });
});
